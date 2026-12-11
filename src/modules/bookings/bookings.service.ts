import { randomUUID } from 'node:crypto';
import {
  Booking,
  BookingAssignmentStatus,
  BookingMessageChannel,
  BookingStatus,
  NotificationType,
  Prisma,
  RoleCode,
  SlotStatus,
  TrainerAccountStatus,
  UserStatus,
} from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors';
import {
  formatUtcDateOnly,
  isValidIanaTimeZone,
  localDateTimeToUtc,
} from '../../common/utils/timezone.utils';
import { prisma } from '../../config/database';
import { emailService } from '../../integrations/email/email.service';
import { notificationsService } from '../notifications';
import { getTrainerProfileOrThrow } from '../trainer/trainer.shared';
import { assertNoOccupiedWindow, lockBooking, lockTrainer, readScheduleProposal, sessionWindow, trainerOccupied, type ScheduleProposal } from './bookings.coordination';
import { TERMINAL_BOOKING_STATUSES } from './bookings.constants';
import { confirmedSessionEnd, toBookingDetailDto, toBookingMessageDto, toBookingSummaryDto } from './bookings.mapper';
import { bookingsRepository } from './bookings.repository';
import {
  AdminBookingsFilter,
  ApplicantBookingsFilter,
  CreateBookingRequestInput,
  TrainerBookingsFilter,
  TrainerSessionsFilter,
} from './bookings.types';

function assertNoDirectContactInfo(body: string): void {
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/i.test(body);
  const hasPhone = /(?:\+?\d[\d\s\-().]{6,}\d)/.test(body);
  const hasExternalContactLink = /(?:whatsapp|wa\.me|t\.me|telegram|skype|zoom\.us|meet\.google|instagram\.com|linkedin\.com)/i.test(
    body,
  );
  if (hasEmail || hasPhone || hasExternalContactLink) {
    throw new BadRequestError(
      'Direct contact information (emails, phone numbers, social links, or personal meeting URLs) cannot be shared. Please request Admin Operations to coordinate.',
    );
  }
}

function sanitizeSummaryForApplicant<
  T extends {
    trainerPayoutFee: number | null;
    trainerPayoutCurrency: string | null;
  },
>(dto: T): T {
  return {
    ...dto,
    trainerPayoutFee: null,
    trainerPayoutCurrency: null,
  };
}

function applicantBookingHistoryReason(history: ReturnType<typeof toBookingDetailDto>['statusHistory'][number]) {
  const metadata = history.metadata;
  const isPricing = Boolean(metadata && typeof metadata === 'object' && !Array.isArray(metadata)
    && ('finalFee' in metadata || 'trainerPayoutFee' in metadata));
  if (isPricing || /Admin updated session pricing \(/i.test(history.reason ?? '')) {
    return 'Admin updated the session fee.';
  }
  return history.reason;
}

function proposalHasCurrentQuote(
  proposal: ScheduleProposal | null,
  booking: Pick<Booking, 'adminQuotedFee' | 'adminQuotedCurrency'>,
) {
  return proposal?.applicantFee !== undefined && proposal.applicantCurrency !== undefined &&
    booking.adminQuotedFee !== null && proposal.applicantFee === Number(booking.adminQuotedFee) &&
    proposal.applicantCurrency === booking.adminQuotedCurrency;
}

function sanitizeDetailForApplicant(dto: ReturnType<typeof toBookingDetailDto>) {
  // Keep internal trainer-admin assignment/acceptance/rejection chatter and trainer fees hidden from Applicants
  const hiddenInternalStatuses: BookingStatus[] = [
    BookingStatus.ASSIGNED_TO_TRAINER,
    BookingStatus.ACCEPTED_BY_TRAINER,
    BookingStatus.REJECTED_BY_TRAINER,
  ];
  return sanitizeSummaryForApplicant({
    ...dto,
    adminNotes: null,
    offeringPrice: null,
    offeringCurrency: null,
    assignments: [],
    responses: [],
    statusHistory: dto.statusHistory
      .filter((h) => !hiddenInternalStatuses.includes(h.toStatus))
      .map((h) => ({
        ...h,
        metadata: null,
        reason: applicantBookingHistoryReason(h),
        actorName: h.actorRole === RoleCode.APPLICANT ? h.actorName : 'Find My Trainer Team',
      })),
  });
}

function sanitizeSummaryForTrainer<
  T extends {
    applicantName: string;
    applicantEmail: string;
    requestedTrainerName: string;
    adminQuotedFee: number | null;
    adminQuotedCurrency: string | null;
  },
>(dto: T): T {
  return {
    ...dto,
    applicantName: 'Verified Learner (Admin Coordinated)',
    applicantEmail: '',
    adminQuotedFee: null,
    adminQuotedCurrency: null,
  };
}

function sanitizeDetailForTrainer(dto: ReturnType<typeof toBookingDetailDto>) {
  const trainerAllowedStatuses: BookingStatus[] = [
    BookingStatus.ASSIGNED_TO_TRAINER,
    BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED,
    BookingStatus.ACCEPTED_BY_TRAINER,
    BookingStatus.REJECTED_BY_TRAINER,
    BookingStatus.PENDING_ADMIN_CONFIRMATION,
    BookingStatus.CONFIRMED,
    BookingStatus.COMPLETED,
    BookingStatus.CANCELLED,
  ];
  return {
    ...sanitizeSummaryForTrainer(dto),
    adminNotes: null,
    offeringPrice: null,
    offeringCurrency: null,
    scheduleProposal: null,
    confirmation: dto.confirmation
      ? {
        ...dto.confirmation,
        finalFee: 0,
      }
      : null,
    assignments: [],
    statusHistory: dto.statusHistory
      .filter((h) => trainerAllowedStatuses.includes(h.toStatus))
      .map((h) => ({
        ...h,
        metadata: null,
        actorName: h.actorRole === RoleCode.TRAINER ? 'You' : 'Admin Operations',
        reason:
          h.actorRole === RoleCode.TRAINER
            ? h.reason
            : h.toStatus === BookingStatus.CONFIRMED
              ? 'Schedule finalized and confirmed'
              : 'Training request assigned for your availability check',
      })),
  };
}

async function emailGuestBooking(to: string | undefined, subject: string, message: string) {
  if (!to) return;
  const html = message.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\n', '<br>');
  await emailService.send({ to, subject, text: message, html: `<p>${html}</p>`, templateKey: 'GUEST_BOOKING_UPDATE' });
}

export async function generateNextBookingNumber(tx: Prisma.TransactionClient): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `MT-${year}-`;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(CAST(${year + 924000000} AS bigint))`;
  const existing = await tx.booking.findMany({
    where: { bookingNumber: { startsWith: prefix } },
    select: { bookingNumber: true },
    orderBy: { bookingNumber: 'desc' },
    take: 1,
  });

  const lastSeq = existing[0]?.bookingNumber
    ? Number(existing[0].bookingNumber.replace(prefix, '')) || 0
    : 0;
  const nextSeq = String(lastSeq + 1).padStart(5, '0');
  return `${prefix}${nextSeq}`;
}

export const bookingsService = {
  async createRequest(applicantUserId: string, input: CreateBookingRequestInput) {
    if (!isValidIanaTimeZone(input.timeZone)) {
      throw new BadRequestError(`Invalid timezone: ${input.timeZone}`);
    }

    const trainerSkill = await bookingsRepository.findPublishedTrainerSkill(
      input.trainerId,
      input.trainerSkillId,
    );
    if (!trainerSkill) {
      throw new NotFoundError('Selected trainer or skill is not currently published');
    }

    if (input.trainingType === 'ONE_TO_ONE' && input.learnersCount !== 1) {
      throw new BadRequestError('One-to-one training is for one learner');
    }
    let offering = null;
    if (input.trainingOfferingId) {
      offering = await bookingsRepository.findActiveOffering(input.trainingOfferingId, input.trainerId);
      if (!offering) {
        throw new BadRequestError('Selected training offering is inactive or unavailable');
      }
      if (offering.trainerSkillId !== input.trainerSkillId || offering.trainingMode !== input.trainingMode ||
          offering.trainingType !== input.trainingType) {
        throw new BadRequestError('Selected offering does not match the requested skill, mode, or session type');
      }
      if (input.learnersCount > offering.maxBatchSize) {
        throw new BadRequestError(
          `Learners count (${input.learnersCount}) exceeds offering max capacity (${offering.maxBatchSize})`,
        );
      }
    }

    if (input.availabilitySlotId) {
      const slot = await bookingsRepository.findSlotById(input.availabilitySlotId);
      if (!slot || slot.trainerProfileId !== input.trainerId) {
        throw new BadRequestError('Selected availability slot does not belong to this trainer');
      }
      if (slot.status !== SlotStatus.AVAILABLE || slot.bookedSeats + input.learnersCount > slot.totalCapacity) {
        throw new ConflictError('Selected slot does not have enough available seats');
      }
    }

    const hasTiming = Boolean(input.preferredDate || input.preferredStartTime || input.preferredEndTime || input.availabilitySlotId);
    if (hasTiming && (!input.preferredDate || !input.preferredStartTime || !input.preferredEndTime)) {
      throw new BadRequestError('Either omit timing or send the full date and time window');
    }
    const window = input.preferredDate && input.preferredStartTime && input.preferredEndTime
      ? sessionWindow(input.preferredDate, input.preferredStartTime, input.preferredEndTime, input.timeZone) : null;

    const created = await prisma.$transaction(async (tx) => {
      const bookingNumber = await generateNextBookingNumber(tx);
      const booking = await tx.booking.create({
        data: {
          bookingNumber,
          applicantUserId,
          requestedTrainerId: input.trainerId,
          trainerSkillId: input.trainerSkillId,
          trainingOfferingId: input.trainingOfferingId,
          availabilitySlotId: input.availabilitySlotId,
          trainingMode: input.trainingMode,
          trainingType: input.trainingType,
          learnersCount: input.learnersCount,
          preferredDate: window?.day ?? null,
          coordinationMode: !window,
          preferredStartTime: input.preferredStartTime,
          preferredEndTime: input.preferredEndTime,
          timeZone: input.timeZone,
          preferredStartUtc: window?.from ?? null,
          preferredEndUtc: window?.to ?? null,
          learningGoals: input.learningGoals,
          applicantNotes: input.applicantNotes,
          adminQuotedFee:
            offering && offering.adminDisplayPrice !== null ? offering.adminDisplayPrice : null,
          adminQuotedCurrency:
            offering && offering.adminDisplayPrice !== null ? offering.currency : null,
          status: BookingStatus.REQUESTED,
        },
        include: bookingsRepository.DETAIL_INCLUDE,
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          actorUserId: applicantUserId,
          actorRole: RoleCode.APPLICANT,
          fromStatus: null,
          toStatus: BookingStatus.REQUESTED,
          reason: 'Booking request submitted by applicant',
        },
      });

      return booking;
    });

    const reloaded = (await bookingsRepository.findDetailById(created.id)) ?? created;

    await Promise.all([
      notificationsService.notifyUser({
        userId: applicantUserId,
        email: reloaded.applicantUser.email,
        type: NotificationType.BOOKING_SUBMITTED,
        title: `Booking Request Submitted (${reloaded.bookingNumber})`,
        message: `Your request for ${reloaded.trainerSkill.skill.name} with ${reloaded.requestedTrainer.user.fullName} has been received and is queued for Admin review.`,
        link: `/applicant/bookings`,
      }),
      notificationsService.notifyAdmins({
        type: NotificationType.BOOKING_SUBMITTED,
        title: `New Booking Request ${reloaded.bookingNumber}`,
        message: `${reloaded.applicantUser.fullName} requested ${reloaded.trainerSkill.skill.name} (${reloaded.trainingMode}).`,
        link: `/admin/bookings`,
      }),
    ]);

    return sanitizeDetailForApplicant(toBookingDetailDto(reloaded));
  },

  async listApplicantBookings(filter: ApplicantBookingsFilter) {
    const { items, total } = await bookingsRepository.findManyApplicant(filter);
    return { items: items.map((i) => sanitizeSummaryForApplicant(toBookingSummaryDto(i))), total };
  },

  async getApplicantBookingDetail(bookingId: string, applicantUserId: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking request not found');
    if (detail.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You do not have permission to view this booking');
    }
    return sanitizeDetailForApplicant(toBookingDetailDto(detail));
  },

  async cancelByApplicant(bookingId: string, applicantUserId: string, reason: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking request not found');
    if (detail.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You cannot cancel another user’s booking');
    }
    return this.executeCancellation(detail, applicantUserId, RoleCode.APPLICANT, reason);
  },

  async replacementDecision(
    bookingId: string,
    applicantUserId: string,
    approved: boolean,
    remarks?: string,
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking request not found');
    if (detail.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You do not own this booking');
    }
    if (detail.status !== BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED) {
      throw new BadRequestError('No alternative trainer proposal is currently awaiting your decision');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextStatus = approved
        ? BookingStatus.ASSIGNED_TO_TRAINER
        : BookingStatus.UNDER_ADMIN_REVIEW;

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          replacementApprovedByApplicant: approved,
          status: nextStatus,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: applicantUserId,
          actorRole: RoleCode.APPLICANT,
          fromStatus: detail.status,
          toStatus: nextStatus,
          reason: remarks || (approved ? 'Applicant accepted alternative trainer proposal' : 'Applicant declined alternative trainer proposal'),
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.ALTERNATIVE_TRAINER_PROPOSED,
      title: `Applicant Replacement Decision (${updated.bookingNumber})`,
      message: `${updated.applicantUser.fullName} ${approved ? 'accepted' : 'declined'} the replacement trainer assignment.`,
      link: `/admin/bookings`,
    });

    return sanitizeDetailForApplicant(toBookingDetailDto(updated));
  },

  async requestReschedule(
    bookingId: string,
    applicantUserId: string,
    input: { preferredDate: string; preferredStartTime: string; preferredEndTime: string; reason: string },
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking request not found');
    if (detail.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You do not own this booking');
    }
    if (TERMINAL_BOOKING_STATUSES.includes(detail.status)) {
      throw new BadRequestError(`Cannot reschedule a ${detail.status.toLowerCase()} booking`);
    }

    if (detail.coordinationMode && detail.status !== BookingStatus.CONFIRMED) {
      throw new ConflictError('Only a confirmed session can be rescheduled. Use the schedule proposal instead.');
    }
    const requested = sessionWindow(input.preferredDate, input.preferredStartTime, input.preferredEndTime, detail.timeZone);
    const updated = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const current = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
      if (current.updatedAt.getTime() !== detail.updatedAt.getTime() || current.status !== detail.status) {
        throw new ConflictError('Booking changed. Refresh before rescheduling.');
      }
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          priorStatusBeforeReschedule: detail.status,
          rescheduleRequestedDate: requested.day,
          rescheduleRequestedStart: input.preferredStartTime,
          rescheduleRequestedEnd: input.preferredEndTime,
          rescheduleReason: input.reason,
          status: BookingStatus.RESCHEDULE_REQUESTED,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: applicantUserId,
          actorRole: RoleCode.APPLICANT,
          fromStatus: detail.status,
          toStatus: BookingStatus.RESCHEDULE_REQUESTED,
          reason: input.reason,
          metadata: {
            requestedDate: input.preferredDate,
            requestedWindow: `${input.preferredStartTime}-${input.preferredEndTime}`,
          },
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.RESCHEDULE_REQUESTED,
      title: `Reschedule Requested (${updated.bookingNumber})`,
      message: `${updated.applicantUser.fullName} requested rescheduling to ${input.preferredDate} (${input.preferredStartTime}–${input.preferredEndTime}).`,
      link: `/admin/bookings`,
    });

    return sanitizeDetailForApplicant(toBookingDetailDto(updated));
  },

  async listAdminBookings(filter: AdminBookingsFilter) {
    const { items, total } = await bookingsRepository.findManyAdmin(filter);
    return { items: items.map(toBookingSummaryDto), total };
  },

  async getAdminBookingDetail(bookingId: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    return toBookingDetailDto(detail);
  },

  async adminStartReview(bookingId: string, adminUserId: string, adminNotes?: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (TERMINAL_BOOKING_STATUSES.includes(detail.status)) {
      throw new BadRequestError(`Booking is already ${detail.status}`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.UNDER_ADMIN_REVIEW,
          ...(adminNotes !== undefined ? { adminNotes } : {}),
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: detail.status,
          toStatus: BookingStatus.UNDER_ADMIN_REVIEW,
          reason: adminNotes || 'Moved to Admin review',
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await notificationsService.notifyUser({
      userId: updated.applicantUserId,
      email: updated.applicantUser.email,
      type: NotificationType.BOOKING_UNDER_REVIEW,
      title: `Booking Under Admin Review (${updated.bookingNumber})`,
      message: `An Admin coordinator is reviewing your ${updated.trainerSkill.skill.name} booking request.`,
      link: `/applicant/bookings`,
    });

    return sanitizeDetailForTrainer(toBookingDetailDto(updated));
  },

  async adminAssignTrainer(
    bookingId: string,
    adminUserId: string,
    trainerId?: string,
    notes?: string,
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (TERMINAL_BOOKING_STATUSES.includes(detail.status) || detail.status === BookingStatus.CONFIRMED) {
      throw new BadRequestError(`Cannot assign trainer when booking status is ${detail.status}`);
    }

    const targetTrainerId = trainerId || detail.requestedTrainerId;
    const trainer = await bookingsRepository.findTrainerBasic(targetTrainerId);
    if (!trainer) {
      throw new NotFoundError('Target trainer is not active/approved');
    }

    if (detail.coordinationMode) {
      return prisma.$transaction(async (tx) => {
        await lockBooking(tx, bookingId);
        const locked = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
        if (![BookingStatus.REQUESTED, BookingStatus.UNDER_ADMIN_REVIEW, BookingStatus.ASSIGNED_TO_TRAINER, BookingStatus.PENDING_ADMIN_CONFIRMATION].some((status) => status === locked.status)) {
          throw new ConflictError('Booking no longer accepts allotment');
        }
        if (locked.assignedTrainerId === targetTrainerId) {
          return toBookingDetailDto(await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE }));
        }
        const skill = await tx.trainerSkill.findFirst({ where: { id: locked.trainerSkillId }, select: { skillId: true } });
        const targetSkill = skill && await tx.trainerSkill.findFirst({
          where: {
            trainerProfileId: targetTrainerId, skillId: skill.skillId,
            trainerProfile: { accountStatus: TrainerAccountStatus.APPROVED, user: { status: UserStatus.ACTIVE } },
          },
          include: { trainerProfile: { select: { modeSetting: true } } },
        });
        if (!targetSkill) throw new BadRequestError('Choose an active trainer who teaches the requested skill');
        const selectedOffering = locked.trainingOfferingId
          ? await tx.trainingOffering.findFirst({
              where: {
                trainerSkillId: targetSkill.id, isActive: true, trainingMode: locked.trainingMode,
                trainingType: locked.trainingType, maxBatchSize: { gte: locked.learnersCount },
                ...(targetSkill.id === locked.trainerSkillId ? { id: locked.trainingOfferingId } : {}),
              },
              orderBy: { id: 'asc' },
            })
          : null;
        if (locked.trainingOfferingId && !selectedOffering) {
          throw new BadRequestError('The selected trainer needs a compatible offering with enough capacity');
        }
        if (!locked.trainingOfferingId) {
          const mode = targetSkill.trainerProfile.modeSetting;
          const enabled = locked.trainingMode === 'ONLINE' ? mode?.onlineEnabled ?? true : Boolean(mode?.offlineEnabled);
          if (!enabled && !await tx.trainingOffering.findFirst({
            where: { trainerSkillId: targetSkill.id, isActive: true, trainingMode: locked.trainingMode,
              trainingType: locked.trainingType, maxBatchSize: { gte: locked.learnersCount } },
            select: { id: true },
          })) throw new BadRequestError('The selected trainer does not support the requested training mode');
        }
        await tx.bookingAssignment.updateMany({
          where: { bookingId, status: BookingAssignmentStatus.PENDING },
          data: { status: BookingAssignmentStatus.SUPERSEDED },
        });
        await tx.bookingAssignment.create({
          data: {
            bookingId, trainerProfileId: targetTrainerId, assignedById: adminUserId,
            isAlternative: targetTrainerId !== locked.requestedTrainerId, status: BookingAssignmentStatus.PENDING, notes,
          },
        });
        await tx.booking.update({
          where: { id: bookingId },
          data: {
            assignedTrainerId: targetTrainerId, trainerSkillId: targetSkill.id,
            trainingOfferingId: selectedOffering?.id ?? null, scheduleProposal: Prisma.DbNull,
            status: BookingStatus.ASSIGNED_TO_TRAINER, ...(notes ? { adminNotes: notes } : {}),
          },
        });
        await tx.bookingStatusHistory.create({
          data: {
            bookingId, actorUserId: adminUserId, actorRole: RoleCode.ADMIN, fromStatus: locked.status,
            toStatus: BookingStatus.ASSIGNED_TO_TRAINER, reason: 'Admin allotted a trainer; no time reserved',
            metadata: { assignedTrainerId: targetTrainerId },
          },
        });
        return toBookingDetailDto(await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE }));
      });
    }
    if (!detail.preferredDate || !detail.preferredStartTime || !detail.preferredEndTime) {
      throw new ConflictError('This legacy booking does not contain a time window');
    }

    const startUtc =
      detail.preferredStartUtc ??
      localDateTimeToUtc(
        formatUtcDateOnly(detail.preferredDate),
        detail.preferredStartTime,
        detail.timeZone,
      );
    const endUtc =
      detail.preferredEndUtc ??
      localDateTimeToUtc(
        formatUtcDateOnly(detail.preferredDate),
        detail.preferredEndTime,
        detail.timeZone,
      );

    const conflict = await bookingsRepository.findOverlappingConfirmedBooking(
      targetTrainerId,
      startUtc,
      endUtc,
      detail.id,
    );
    if (conflict) {
      throw new ConflictError(
        `Trainer already has confirmed booking ${conflict.bookingNumber} at that time`,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.bookingAssignment.updateMany({
        where: { bookingId, status: BookingAssignmentStatus.PENDING },
        data: { status: BookingAssignmentStatus.SUPERSEDED },
      });

      await tx.bookingAssignment.create({
        data: {
          bookingId,
          trainerProfileId: targetTrainerId,
          assignedById: adminUserId,
          isAlternative: targetTrainerId !== detail.requestedTrainerId,
          status: BookingAssignmentStatus.PENDING,
          notes,
        },
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          assignedTrainerId: targetTrainerId,
          status: BookingStatus.ASSIGNED_TO_TRAINER,
          ...(notes ? { adminNotes: notes } : {}),
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: detail.status,
          toStatus: BookingStatus.ASSIGNED_TO_TRAINER,
          reason: notes || `Assigned to trainer ${trainer.user.fullName}`,
          metadata: { assignedTrainerId: targetTrainerId },
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await notificationsService.notifyUser({
      userId: trainer.user.id,
      email: trainer.user.email,
      type: NotificationType.BOOKING_ASSIGNED,
      title: `New Training Assignment (${updated.bookingNumber})`,
      message: `Admin assigned ${updated.trainerSkill.skill.name} (${updated.trainingMode}) for ${formatUtcDateOnly(detail.preferredDate)} ${detail.preferredStartTime}–${detail.preferredEndTime}. Please respond in your Trainer Portal.`,
      link: `/trainer/bookings`,
    });

    return sanitizeDetailForTrainer(toBookingDetailDto(updated));
  },

  async adminReassignAlternative(
    bookingId: string,
    adminUserId: string,
    input: { trainerId: string; requiresApplicantApproval: boolean; notes: string },
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (TERMINAL_BOOKING_STATUSES.includes(detail.status) || detail.status === BookingStatus.CONFIRMED) {
      throw new BadRequestError(`Cannot reassign when booking is ${detail.status}`);
    }

    if (detail.coordinationMode) return this.adminAssignTrainer(bookingId, adminUserId, input.trainerId, input.notes);
    if (!detail.preferredDate || !detail.preferredStartTime || !detail.preferredEndTime) {
      throw new ConflictError('This legacy booking does not contain a time window');
    }

    const trainer = await bookingsRepository.findTrainerBasic(input.trainerId);
    if (!trainer) {
      throw new NotFoundError('Alternative trainer not found or inactive');
    }

    const startUtc =
      detail.preferredStartUtc ??
      localDateTimeToUtc(
        formatUtcDateOnly(detail.preferredDate),
        detail.preferredStartTime,
        detail.timeZone,
      );
    const endUtc =
      detail.preferredEndUtc ??
      localDateTimeToUtc(
        formatUtcDateOnly(detail.preferredDate),
        detail.preferredEndTime,
        detail.timeZone,
      );

    const conflict = await bookingsRepository.findOverlappingConfirmedBooking(
      input.trainerId,
      startUtc,
      endUtc,
      detail.id,
    );
    if (conflict) {
      throw new ConflictError(
        `Alternative trainer has overlapping confirmed booking ${conflict.bookingNumber}`,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.bookingAssignment.updateMany({
        where: { bookingId, status: BookingAssignmentStatus.PENDING },
        data: { status: BookingAssignmentStatus.SUPERSEDED },
      });

      await tx.bookingAssignment.create({
        data: {
          bookingId,
          trainerProfileId: input.trainerId,
          assignedById: adminUserId,
          isAlternative: true,
          status: BookingAssignmentStatus.PENDING,
          notes: input.notes,
        },
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          assignedTrainerId: input.trainerId,
          requiresReplacementApproval: input.requiresApplicantApproval,
          replacementApprovedByApplicant: input.requiresApplicantApproval ? null : true,
          status: BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED,
          adminNotes: input.notes,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: detail.status,
          toStatus: BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED,
          reason: input.notes,
          metadata: {
            alternativeTrainerId: input.trainerId,
            requiresApplicantApproval: input.requiresApplicantApproval,
          },
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await Promise.all([
      ...(input.requiresApplicantApproval
        ? [
          notificationsService.notifyUser({
            userId: updated.applicantUserId,
            email: updated.applicantUser.email,
            type: NotificationType.ALTERNATIVE_TRAINER_PROPOSED,
            title: `Alternative Trainer Proposed (${updated.bookingNumber})`,
            message: `${trainer.user.fullName} has been proposed for ${updated.trainerSkill.skill.name}. Please review and confirm in My Bookings.`,
            link: `/applicant/bookings`,
          }),
        ]
        : []),
      notificationsService.notifyUser({
        userId: trainer.user.id,
        email: trainer.user.email,
        type: NotificationType.BOOKING_ASSIGNED,
        title: `Alternative Training Assignment (${updated.bookingNumber})`,
        message: `Admin assigned ${updated.bookingNumber} (${updated.trainerSkill.skill.name}) to you. Please respond in your Trainer Portal.`,
        link: `/trainer/bookings`,
      }),
    ]);

    return sanitizeDetailForTrainer(toBookingDetailDto(updated));
  },

  async adminSuggestTimings(
    bookingId: string,
    adminUserId: string,
    suggestedSlots: Array<{ date: string; startTime: string; endTime: string }>,
    notes?: string,
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');

    if (detail.coordinationMode) throw new BadRequestError('Use the schedule proposal action for this request');

    const updated = await prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.PENDING_ADMIN_CONFIRMATION,
          ...(notes ? { adminNotes: notes } : {}),
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: detail.status,
          toStatus: BookingStatus.PENDING_ADMIN_CONFIRMATION,
          reason: notes || 'Admin suggested alternative training timings',
          metadata: { suggestedSlots },
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await notificationsService.notifyUser({
      userId: updated.applicantUserId,
      email: updated.applicantUser.email,
      type: NotificationType.ALTERNATIVE_TIMING_SUGGESTED,
      title: `Alternative Timings Suggested (${updated.bookingNumber})`,
      message: `Admin suggested alternative slot(s): ${suggestedSlots.map((s) => `${s.date} ${s.startTime}-${s.endTime}`).join(', ')}.`,
      link: `/applicant/bookings`,
    });

    return sanitizeDetailForTrainer(toBookingDetailDto(updated));
  },

  async allotmentCandidates(bookingId: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    const eligibility = {
      trainerSkill: { skillId: detail.trainerSkill.skillId },
      isActive: true, trainingMode: detail.trainingMode,
      trainingType: detail.trainingType, maxBatchSize: { gte: detail.learnersCount },
    } satisfies Prisma.TrainingOfferingWhereInput;
    const candidateMode = detail.trainingMode === 'ONLINE'
      ? { OR: [{ modeSetting: { onlineEnabled: true } }, { modeSetting: null }, { offerings: { some: eligibility } }] }
      : { OR: [{ modeSetting: { offlineEnabled: true } }, { offerings: { some: eligibility } }] };
    const rows = await prisma.trainerProfile.findMany({
      where: {
        accountStatus: TrainerAccountStatus.APPROVED, user: { status: UserStatus.ACTIVE },
        skills: { some: { skillId: detail.trainerSkill.skillId } },
        ...(detail.trainingOfferingId ? { offerings: { some: eligibility } } : candidateMode),
      },
      orderBy: [{ user: { fullName: 'asc' } }, { id: 'asc' }], take: 100,
      select: { id: true, user: { select: { fullName: true } } },
    });
    return rows.map(({ id, user }) => ({ id, fullName: user.fullName }));
  },

  async occupiedSchedule(bookingId: string, date: string, trainerId?: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    const target = trainerId ?? detail.assignedTrainerId ?? detail.requestedTrainerId;
    const trainer = await bookingsRepository.findTrainerBasic(target);
    if (!trainer) throw new NotFoundError('Target trainer is not active or approved');
    return {
      trainerId: target, date, timeZone: detail.timeZone,
      occupied: await trainerOccupied(prisma, target, date, detail.timeZone, bookingId),
    };
  },

  async proposeSchedule(bookingId: string, adminUserId: string, input: { date: string; startTime: string; endTime: string }) {
    const result = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const detail = await tx.booking.findUnique({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE });
      if (!detail) throw new NotFoundError('Booking not found');
      if (!detail.coordinationMode || !detail.assignedTrainerId ||
          ![BookingStatus.ASSIGNED_TO_TRAINER, BookingStatus.PENDING_ADMIN_CONFIRMATION].some((status) => status === detail.status)) {
        throw new ConflictError('Allot a trainer to an open request before proposing a schedule');
      }
      if (detail.adminQuotedFee === null || !detail.adminQuotedCurrency || !/^[A-Z]{3}$/.test(detail.adminQuotedCurrency)) {
        throw new ConflictError('Save the applicant fee and currency before sending a proposal');
      }
      const proposal: ScheduleProposal = {
        ...input, id: randomUUID(), trainerId: detail.assignedTrainerId, timeZone: detail.timeZone,
        applicantFee: Number(detail.adminQuotedFee), applicantCurrency: detail.adminQuotedCurrency, status: 'PENDING',
      };
      sessionWindow(proposal.date, proposal.startTime, proposal.endTime, proposal.timeZone);
      await lockTrainer(tx, proposal.trainerId);
      await assertNoOccupiedWindow(tx, proposal.trainerId, proposal, bookingId);
      await tx.booking.update({
        where: { id: bookingId }, data: { scheduleProposal: proposal, status: BookingStatus.PENDING_ADMIN_CONFIRMATION },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId, actorUserId: adminUserId, actorRole: RoleCode.ADMIN, fromStatus: detail.status,
          toStatus: BookingStatus.PENDING_ADMIN_CONFIRMATION, reason: 'Admin proposed the session time and fee',
          metadata: { scheduleProposalId: proposal.id },
        },
      });
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE });
    });
    const proposed = readScheduleProposal(result.scheduleProposal)!;
    if (!result.guestBooking) await notificationsService.notifyUser({
      userId: result.applicantUserId, email: result.applicantUser.email,
      type: NotificationType.ALTERNATIVE_TIMING_SUGGESTED,
      title: `Session time and fee proposed (${result.bookingNumber})`,
      message: `Review ${result.assignedTrainer?.user.fullName ?? 'the trainer'} and the proposed time: ${proposed.date} ${proposed.startTime}–${proposed.endTime} (${proposed.timeZone}), total fee ${proposed.applicantCurrency} ${proposed.applicantFee}.`,
      link: `/applicant/bookings?bookingId=${bookingId}`,
    });
    return toBookingDetailDto(result);
  },

  async decideSchedule(bookingId: string, actorId: string, proposalId: string, accepted: boolean,
    guestAuth?: { hash: string } | { method: 'PHONE' | 'EMAIL'; evidence: string }) {
    const result = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const detail = await tx.booking.findUnique({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE });
      if (!detail || (guestAuth ? !detail.guestBooking : detail.guestBooking || detail.applicantUserId !== actorId)) {
        throw new NotFoundError('Booking not found');
      }
      if (guestAuth && 'hash' in guestAuth && (
        detail.guestApprovalTokenHash !== guestAuth.hash || detail.guestApprovalProposalId !== proposalId ||
        !detail.guestApprovalExpiresAt || detail.guestApprovalExpiresAt <= new Date())) {
        throw new ConflictError('This approval link is no longer valid. Ask the coordinator for the latest offer.');
      }
      const proposal = readScheduleProposal(detail.scheduleProposal);
      if (!detail.coordinationMode ||
          (detail.status !== BookingStatus.PENDING_ADMIN_CONFIRMATION &&
           detail.status !== BookingStatus.ACCEPTED_BY_TRAINER) ||
          !proposal || proposal.id !== proposalId || proposal.status !== 'PENDING' ||
          proposal.trainerId !== detail.assignedTrainerId) {
        throw new ConflictError('This proposal is no longer pending. Refresh to see the latest schedule.');
      }
      if (!proposalHasCurrentQuote(proposal, detail)) throw new ConflictError('Admin needs to send a new proposal with the current fee');
      if (accepted) sessionWindow(proposal.date, proposal.startTime, proposal.endTime, proposal.timeZone);
      const status = accepted ? BookingStatus.PENDING_ADMIN_CONFIRMATION : BookingStatus.ASSIGNED_TO_TRAINER;
      await tx.booking.update({
        where: { id: bookingId }, data: {
          status, scheduleProposal: { ...proposal, status: accepted ? 'ACCEPTED' : 'DECLINED' },
          ...(guestAuth ? { guestApprovalTokenHash: null, guestApprovalProposalId: null, guestApprovalExpiresAt: null } : {}),
        },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId, actorUserId: actorId, actorRole: guestAuth && 'method' in guestAuth ? RoleCode.ADMIN : RoleCode.APPLICANT,
          fromStatus: detail.status, toStatus: status,
          reason: guestAuth && 'method' in guestAuth ? `Admin recorded guest approval by ${guestAuth.method.toLowerCase()}`
            : accepted ? 'Applicant accepted the proposed time and fee' : 'Applicant asked for another time',
          metadata: {
            scheduleProposalId: proposal.id,
            ...(guestAuth && 'method' in guestAuth ? { approvalChannel: guestAuth.method, evidence: guestAuth.evidence }
              : guestAuth ? { approvalChannel: 'SECURE_LINK' } : {}),
          },
        },
      });
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE });
    });
    await notificationsService.notifyAdmins({
      type: NotificationType.BOOKING_UNDER_REVIEW, title: `Schedule response (${result.bookingNumber})`,
      message: accepted ? 'The applicant accepted the proposed time and fee.' : 'The applicant requested another time.',
      link: `/admin/bookings?bookingId=${bookingId}`,
    });
    return sanitizeDetailForApplicant(toBookingDetailDto(result));
  },

  async adminConfirmBooking(
    bookingId: string,
    adminUserId: string,
    input: {
      confirmedDate?: string;
      confirmedStartTime?: string;
      confirmedEndTime?: string;
      availabilitySlotId?: string;
      meetingLinkOrVenue?: string;
      finalFee?: number;
      currency?: string;
      trainerPayoutFee?: number;
      trainerPayoutCurrency?: string;
      adminNotes?: string;
    },
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.status === BookingStatus.CONFIRMED && detail.confirmation) return toBookingDetailDto(detail);
    if (TERMINAL_BOOKING_STATUSES.includes(detail.status)) {
      throw new BadRequestError(`Cannot confirm a ${detail.status.toLowerCase()} booking`);
    }
    if (!detail.assignedTrainerId) {
      throw new BadRequestError('Assign a trainer and receive confirmation before finalizing');
    }
    if (detail.status === BookingStatus.REJECTED_BY_TRAINER) {
      throw new BadRequestError('Assigned trainer rejected this request; assign an alternative trainer first');
    }
    if (detail.requiresReplacementApproval && detail.replacementApprovedByApplicant === false) {
      throw new BadRequestError('Applicant declined the replacement trainer');
    }

    const assignedTrainerId = detail.assignedTrainerId;
    const proposal = readScheduleProposal(detail.scheduleProposal);
    if (detail.coordinationMode &&
        ((detail.status !== BookingStatus.PENDING_ADMIN_CONFIRMATION &&
          detail.status !== BookingStatus.ACCEPTED_BY_TRAINER) ||
        !proposal || proposal.status !== 'ACCEPTED' || proposal.trainerId !== assignedTrainerId ||
        proposal.timeZone !== detail.timeZone || !proposalHasCurrentQuote(proposal, detail))) {
      throw new ConflictError('The applicant must accept the current proposal before you confirm');
    }
    if (detail.coordinationMode && proposal && (
      (input.confirmedDate && input.confirmedDate !== proposal.date) ||
      (input.confirmedStartTime && input.confirmedStartTime !== proposal.startTime) ||
      (input.confirmedEndTime && input.confirmedEndTime !== proposal.endTime) || input.availabilitySlotId ||
      (input.finalFee !== undefined && input.finalFee !== proposal.applicantFee) ||
      (input.currency !== undefined && input.currency !== proposal.applicantCurrency)
    )) throw new ConflictError('Confirm the agreed time and fee; propose any change to the applicant first');
    if (detail.guestBooking) {
      const join = input.meetingLinkOrVenue ?? detail.meetingLinkOrVenue;
      if (!join) throw new BadRequestError('Enter a meeting link or venue for the guest confirmation');
      if (detail.trainingMode === 'ONLINE') {
        let url: URL | undefined;
        try { url = new URL(join); } catch { /* invalid */ }
        if (!url || url.protocol !== 'https:' || url.username || url.password) {
          throw new BadRequestError('Enter a valid HTTPS meeting link for the guest');
        }
      }
    }
    const confirmedDateStr = detail.coordinationMode ? proposal!.date
      : input.confirmedDate ?? (detail.preferredDate ? formatUtcDateOnly(detail.preferredDate) : null);
    const confirmedStart = detail.coordinationMode ? proposal!.startTime : input.confirmedStartTime ?? detail.preferredStartTime;
    const confirmedEnd = detail.coordinationMode ? proposal!.endTime : input.confirmedEndTime ?? detail.preferredEndTime;
    if (!confirmedDateStr || !confirmedStart || !confirmedEnd) throw new BadRequestError('A complete confirmed time is required');
    const targetSlotId = detail.coordinationMode ? undefined : input.availabilitySlotId ?? detail.availabilitySlotId ?? undefined;
    const { day: confirmedDateObj, from: confirmedStartUtc, to: confirmedEndUtc } =
      sessionWindow(confirmedDateStr, confirmedStart, confirmedEnd, detail.timeZone);

    const { updated, newConfirmation } = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const locked = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE });
      if (locked.status === BookingStatus.CONFIRMED && locked.confirmation) return { updated: locked, newConfirmation: false };
      if (locked.updatedAt.getTime() !== detail.updatedAt.getTime() || locked.assignedTrainerId !== assignedTrainerId ||
          locked.status !== detail.status || (detail.coordinationMode &&
            (readScheduleProposal(locked.scheduleProposal)?.id !== proposal?.id || readScheduleProposal(locked.scheduleProposal)?.status !== 'ACCEPTED' || !proposalHasCurrentQuote(proposal, locked)))) {
        throw new ConflictError('Booking changed. Refresh before confirming.');
      }
      await lockTrainer(tx, assignedTrainerId);
      if (detail.coordinationMode) {
        const eligible = await tx.trainerProfile.findFirst({
          where: { id: assignedTrainerId, accountStatus: TrainerAccountStatus.APPROVED, user: { status: UserStatus.ACTIVE } },
          select: { id: true },
        });
        if (!eligible) throw new ConflictError('The allotted trainer is no longer active or approved');
        await assertNoOccupiedWindow(tx, assignedTrainerId, proposal!, bookingId);
      }

      // 1. Transactional Schedule Conflict Check
      const overlapping = await bookingsRepository.findOverlappingConfirmedBooking(
        assignedTrainerId,
        confirmedStartUtc,
        confirmedEndUtc,
        detail.id,
        tx,
      );
      if (overlapping) {
        throw new ConflictError(
          `Schedule conflict: trainer already has confirmed booking ${overlapping.bookingNumber} during ${confirmedDateStr} ${confirmedStart}–${confirmedEnd}`,
        );
      }

      // 2. Offering max capacity check
      let batchGroupId: string | undefined = detail.batchGroupId ?? undefined;
      if (detail.trainingOfferingId) {
        const offering = await tx.trainingOffering.findUnique({
          where: { id: detail.trainingOfferingId },
        });
        if (offering) {
          if (detail.learnersCount > offering.maxBatchSize) {
            throw new ConflictError(
              `Batch capacity exceeded: ${detail.learnersCount} requested > max ${offering.maxBatchSize}`,
            );
          }

          if (targetSlotId) {
            const existingGroup = await tx.batchGroup.findFirst({
              where: {
                trainingOfferingId: offering.id,
                availabilitySlotId: targetSlotId,
                status: 'OPEN',
              },
            });
            if (existingGroup) {
              if (existingGroup.enrolledCount + detail.learnersCount > existingGroup.maxBatchSize) {
                throw new ConflictError(
                  `Batch group "${existingGroup.name}" does not have ${detail.learnersCount} remaining seats`,
                );
              }
              await tx.batchGroup.update({
                where: { id: existingGroup.id },
                data: {
                  enrolledCount: { increment: detail.learnersCount },
                  status:
                    existingGroup.enrolledCount + detail.learnersCount >= existingGroup.maxBatchSize
                      ? 'FULL'
                      : 'OPEN',
                },
              });
              batchGroupId = existingGroup.id;
            } else {
              const createdGroup = await tx.batchGroup.create({
                data: {
                  trainingOfferingId: offering.id,
                  availabilitySlotId: targetSlotId,
                  name: `${offering.title} (${confirmedDateStr})`,
                  trainingMode: detail.trainingMode,
                  trainingType: detail.trainingType,
                  minBatchSize: offering.minBatchSize,
                  maxBatchSize: offering.maxBatchSize,
                  enrolledCount: detail.learnersCount,
                  startDate: confirmedDateObj,
                  status: detail.learnersCount >= offering.maxBatchSize ? 'FULL' : 'OPEN',
                },
              });
              batchGroupId = createdGroup.id;
            }
          }
        }
      }

      // 3. Atomic Slot Seat Reservation
      if (targetSlotId) {
        const slot = await tx.availabilitySlot.findUnique({ where: { id: targetSlotId } });
        if (!slot) {
          throw new BadRequestError('Linked availability slot no longer exists');
        }
        if (slot.trainerProfileId !== assignedTrainerId || slot.trainingMode !== detail.trainingMode ||
            formatUtcDateOnly(slot.slotDate) !== confirmedDateStr || slot.startTime !== confirmedStart || slot.endTime !== confirmedEnd ||
            slot.timeZone !== detail.timeZone) throw new BadRequestError('Linked slot does not match this trainer and time');
        if (slot.status === SlotStatus.BLOCKED) {
          throw new ConflictError('Linked availability slot is blocked');
        }
        if (slot.bookedSeats + detail.learnersCount > slot.totalCapacity) {
          throw new ConflictError(
            `Slot capacity exceeded: only ${Math.max(0, slot.totalCapacity - slot.bookedSeats)} seat(s) left`,
          );
        }
        const newBooked = slot.bookedSeats + detail.learnersCount;
        await tx.availabilitySlot.update({
          where: { id: slot.id },
          data: {
            bookedSeats: newBooked,
            status: newBooked >= slot.totalCapacity ? SlotStatus.FULL : SlotStatus.AVAILABLE,
          },
        });
      }

      const decidedFee = detail.coordinationMode ? proposal!.applicantFee! :
        input.finalFee !== undefined
          ? input.finalFee
          : detail.adminQuotedFee !== null
            ? Number(detail.adminQuotedFee)
            : 0;
      const decidedCurrency = detail.coordinationMode ? proposal!.applicantCurrency! :
        input.currency || detail.adminQuotedCurrency || detail.trainingOffering?.currency || 'INR';

      const decidedPayout =
        input.trainerPayoutFee !== undefined
          ? input.trainerPayoutFee
          : detail.trainerPayoutFee !== null
            ? Number(detail.trainerPayoutFee)
            : detail.trainingOffering?.price !== undefined
              ? Number(detail.trainingOffering.price)
              : null;
      const decidedPayoutCurrency =
        input.trainerPayoutCurrency || detail.trainerPayoutCurrency || decidedCurrency;

      // 4. Create Confirmation & Participant Records
      await tx.bookingConfirmation.create({
        data: {
          bookingId: detail.id,
          confirmedById: adminUserId,
          availabilitySlotId: targetSlotId,
          batchGroupId,
          confirmedDate: confirmedDateObj,
          confirmedStartTime: confirmedStart,
          confirmedEndTime: confirmedEnd,
          timeZone: detail.timeZone,
          meetingLinkOrVenue: input.meetingLinkOrVenue ?? detail.meetingLinkOrVenue,
          finalFee: decidedFee,
          currency: decidedCurrency,
        },
      });

      await tx.bookingParticipant.create({
        data: {
          bookingId: detail.id,
          applicantUserId: detail.applicantUserId,
          participantName: detail.applicantUser.fullName,
          participantEmail: detail.applicantUser.email,
          seatsReserved: detail.learnersCount,
          status: 'CONFIRMED',
        },
      });

      if (detail.guestBooking && detail.applicantUserId) {
        await tx.applicantProfile.upsert({
          where: { userId: detail.applicantUserId },
          update: {},
          create: { userId: detail.applicantUserId },
        });
      }

      await tx.booking.update({
        where: { id: detail.id },
        data: {
          availabilitySlotId: targetSlotId,
          batchGroupId,
          confirmedDate: confirmedDateObj,
          confirmedStartTime: confirmedStart,
          confirmedEndTime: confirmedEnd,
          confirmedStartUtc,
          confirmedEndUtc,
          adminQuotedFee: decidedFee,
          adminQuotedCurrency: decidedCurrency,
          ...(decidedPayout !== null
            ? {
              trainerPayoutFee: decidedPayout,
              trainerPayoutCurrency: decidedPayoutCurrency,
            }
            : {}),
          meetingLinkOrVenue: input.meetingLinkOrVenue ?? detail.meetingLinkOrVenue,
          ...(input.adminNotes ? { adminNotes: input.adminNotes } : {}),
          status: BookingStatus.CONFIRMED,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: detail.id,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: detail.status,
          toStatus: BookingStatus.CONFIRMED,
          reason: input.adminNotes || 'Final confirmation issued by Admin',
          metadata: {
            confirmedDate: confirmedDateStr,
            confirmedWindow: `${confirmedStart}-${confirmedEnd}`,
          },
        },
      });

      if (detail.coordinationMode) await tx.bookingAssignment.updateMany({
        where: { bookingId, trainerProfileId: assignedTrainerId, status: BookingAssignmentStatus.PENDING },
        data: { status: BookingAssignmentStatus.ACCEPTED, respondedAt: new Date() },
      });
      return { updated: await tx.booking.findUniqueOrThrow({
        where: { id: detail.id },
        include: bookingsRepository.DETAIL_INCLUDE,
      }), newConfirmation: true };
    });

    if (!newConfirmation) return toBookingDetailDto(updated);
    const trainerUser = updated.assignedTrainer?.user;
    await Promise.all([
      updated.guestBooking ? emailGuestBooking(updated.sourceInquiry?.email,
        `Booking Confirmed (${updated.bookingNumber})`,
        `Your training session is confirmed for ${confirmedDateStr}, ${confirmedStart}–${confirmedEnd} (${updated.timeZone}).\nTotal fee: ${updated.confirmation?.currency} ${updated.confirmation?.finalFee}.\nMeeting link or venue: ${updated.meetingLinkOrVenue || 'Please contact the coordinator for joining details.'}`)
      : notificationsService.notifyUser({
        userId: updated.applicantUserId,
        email: updated.applicantUser.email,
        type: NotificationType.BOOKING_CONFIRMED,
        title: `Booking Confirmed (${updated.bookingNumber})`,
        message: `Your ${updated.trainerSkill.skill.name} session with ${updated.assignedTrainer?.user.fullName ?? 'your trainer'} is CONFIRMED for ${confirmedDateStr} (${confirmedStart}–${confirmedEnd} ${updated.timeZone}).`,
        link: '/applicant/bookings',
      }),
      ...(trainerUser && updated.assignedTrainer
        ? [
          notificationsService.notifyUser({
            userId: updated.assignedTrainer.userId,
            type: NotificationType.BOOKING_CONFIRMED,
            title: `Session Confirmed (${updated.bookingNumber})`,
            message: `Session ${updated.bookingNumber} for ${updated.trainerSkill.skill.name} is CONFIRMED for ${confirmedDateStr} (${confirmedStart}–${confirmedEnd} ${updated.timeZone}). Coordinated via Admin Operations.`,
            link: `/trainer/sessions`,
          }),
        ]
        : []),
    ]);

    return toBookingDetailDto(updated);
  },

  async adminCompleteBooking(bookingId: string, adminUserId: string, notes?: string) {
    const { updated, newlyCompleted } = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const detail = await tx.booking.findUnique({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE });
      if (!detail) throw new NotFoundError('Booking not found');
      if (detail.status === BookingStatus.COMPLETED) return { updated: detail, newlyCompleted: false };
      if (detail.status !== BookingStatus.CONFIRMED) {
        throw new BadRequestError('Only confirmed bookings can be marked as completed');
      }

      const endsAt = confirmedSessionEnd(detail);
      if (!endsAt) throw new ConflictError('A valid confirmed session end time is required');
      if (endsAt.getTime() > Date.now()) throw new ConflictError('This session can be marked completed only after its confirmed end time');

      const result = await tx.booking.updateMany({
        where: { id: bookingId, status: BookingStatus.CONFIRMED, updatedAt: detail.updatedAt },
        data: { status: BookingStatus.COMPLETED, ...(notes ? { adminNotes: notes } : {}) },
      });
      if (result.count !== 1) throw new ConflictError('Booking changed. Refresh before marking it complete.');

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: detail.status,
          toStatus: BookingStatus.COMPLETED,
          reason: notes || 'Session marked completed by Admin',
        },
      });

      return { updated: await tx.booking.findUniqueOrThrow({ where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE }), newlyCompleted: true };
    });
    if (!newlyCompleted) return toBookingDetailDto(updated);

    await Promise.all([
      notificationsService.notifyUser({
        userId: updated.applicantUserId,
        email: updated.applicantUser.email,
        type: NotificationType.BOOKING_COMPLETED,
        title: `Training Completed (${updated.bookingNumber})`,
        message: `Your ${updated.trainerSkill.skill.name} booking is now marked Completed. Thank you for learning with Find My Trainer!`,
        link: `/applicant/bookings`,
      }),
      ...(updated.assignedTrainer
        ? [
          notificationsService.notifyUser({
            userId: updated.assignedTrainer.userId,
            type: NotificationType.BOOKING_COMPLETED,
            title: `Session Completed (${updated.bookingNumber})`,
            message: `Booking ${updated.bookingNumber} for ${updated.trainerSkill.skill.name} is now marked Completed.`,
            link: `/trainer/sessions`,
          }),
        ]
        : []),
    ]);

    return toBookingDetailDto(updated);
  },

  async adminCancelBooking(bookingId: string, adminUserId: string, reason: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    return this.executeCancellation(detail, adminUserId, RoleCode.ADMIN, reason);
  },

  async adminDecideReschedule(
    bookingId: string,
    adminUserId: string,
    input: { approved: boolean; meetingLinkOrVenue?: string; reason?: string },
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.status !== BookingStatus.RESCHEDULE_REQUESTED) {
      throw new BadRequestError('Booking does not have a pending reschedule request');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const current = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
      if (current.updatedAt.getTime() !== detail.updatedAt.getTime() || current.status !== detail.status) {
        throw new ConflictError('Booking changed. Refresh before deciding this reschedule.');
      }
      if (input.approved && detail.rescheduleRequestedDate && detail.rescheduleRequestedStart && detail.rescheduleRequestedEnd) {
        const newDateStr = formatUtcDateOnly(detail.rescheduleRequestedDate);
        const { from: startUtc, to: endUtc } = sessionWindow(
          newDateStr, detail.rescheduleRequestedStart, detail.rescheduleRequestedEnd, detail.timeZone,
        );

        if (detail.assignedTrainerId) {
          await lockTrainer(tx, detail.assignedTrainerId);
          if (detail.coordinationMode) {
            await assertNoOccupiedWindow(tx, detail.assignedTrainerId, {
              date: newDateStr, startTime: detail.rescheduleRequestedStart, endTime: detail.rescheduleRequestedEnd, timeZone: detail.timeZone,
            }, bookingId);
          }
          const conflict = await bookingsRepository.findOverlappingConfirmedBooking(
            detail.assignedTrainerId,
            startUtc,
            endUtc,
            detail.id,
            tx,
          );
          if (conflict) {
            throw new ConflictError(`Reschedule overlaps confirmed booking ${conflict.bookingNumber}`);
          }
        }

        const nextStatus = detail.confirmation ? BookingStatus.CONFIRMED : BookingStatus.UNDER_ADMIN_REVIEW;

        await tx.booking.update({
          where: { id: bookingId },
          data: {
            preferredDate: detail.rescheduleRequestedDate,
            preferredStartTime: detail.rescheduleRequestedStart,
            preferredEndTime: detail.rescheduleRequestedEnd,
            preferredStartUtc: startUtc,
            preferredEndUtc: endUtc,
            ...(detail.confirmation
              ? {
                confirmedDate: detail.rescheduleRequestedDate,
                confirmedStartTime: detail.rescheduleRequestedStart,
                confirmedEndTime: detail.rescheduleRequestedEnd,
                confirmedStartUtc: startUtc,
                confirmedEndUtc: endUtc,
              }
              : {}),
            ...(input.meetingLinkOrVenue ? { meetingLinkOrVenue: input.meetingLinkOrVenue } : {}),
            status: nextStatus,
          },
        });

        if (detail.coordinationMode && detail.confirmation) {
          await tx.bookingConfirmation.update({
            where: { bookingId }, data: {
              confirmedDate: detail.rescheduleRequestedDate,
              confirmedStartTime: detail.rescheduleRequestedStart,
              confirmedEndTime: detail.rescheduleRequestedEnd,
              ...(input.meetingLinkOrVenue ? { meetingLinkOrVenue: input.meetingLinkOrVenue } : {}),
            },
          });
        }
        await tx.bookingStatusHistory.create({
          data: {
            bookingId,
            actorUserId: adminUserId,
            actorRole: RoleCode.ADMIN,
            fromStatus: detail.status,
            toStatus: nextStatus,
            reason: input.reason || `Reschedule approved for ${newDateStr} ${detail.rescheduleRequestedStart}–${detail.rescheduleRequestedEnd}`,
          },
        });
      } else {
        const restoredStatus = detail.priorStatusBeforeReschedule ?? BookingStatus.UNDER_ADMIN_REVIEW;
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: restoredStatus },
        });
        await tx.bookingStatusHistory.create({
          data: {
            bookingId,
            actorUserId: adminUserId,
            actorRole: RoleCode.ADMIN,
            fromStatus: detail.status,
            toStatus: restoredStatus,
            reason: input.reason || 'Reschedule request declined by Admin',
          },
        });
      }

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await notificationsService.notifyUser({
      userId: updated.applicantUserId,
      email: updated.applicantUser.email,
      type: NotificationType.RESCHEDULE_DECIDED,
      title: `Reschedule ${input.approved ? 'Approved' : 'Declined'} (${updated.bookingNumber})`,
      message: input.approved
        ? `Your reschedule request for ${updated.bookingNumber} has been approved.`
        : `Your reschedule request for ${updated.bookingNumber} was declined. ${input.reason ?? ''}`,
      link: `/applicant/bookings`,
    });

    if (input.approved && updated.coordinationMode && updated.assignedTrainer && updated.confirmedDate) {
      await notificationsService.notifyUser({
        userId: updated.assignedTrainer.userId, type: NotificationType.RESCHEDULE_DECIDED,
        title: `Session rescheduled (${updated.bookingNumber})`,
        message: `The session moved to ${formatUtcDateOnly(updated.confirmedDate)} ${updated.confirmedStartTime}–${updated.confirmedEndTime} (${updated.timeZone}).`,
        link: '/trainer/sessions',
      });
    }
    return sanitizeDetailForTrainer(toBookingDetailDto(updated));
  },

  async listTrainerBookings(filter: TrainerBookingsFilter) {
    const trainerProfile = await getTrainerProfileOrThrow(filter.userId);
    const { items, total } = await bookingsRepository.findManyTrainerAssigned(
      trainerProfile.id,
      filter,
    );
    return { items: items.map((i) => sanitizeSummaryForTrainer(toBookingSummaryDto(i))), total };
  },

  async listTrainerSessions(filter: TrainerSessionsFilter) {
    const trainerProfile = await getTrainerProfileOrThrow(filter.userId);
    const { items, total } = await bookingsRepository.findManyTrainerSessions(
      trainerProfile.id,
      filter,
    );
    return { items: items.map((i) => sanitizeSummaryForTrainer(toBookingSummaryDto(i))), total };
  },

  async getTrainerBookingDetail(bookingId: string, userId: string) {
    const trainerProfile = await getTrainerProfileOrThrow(userId);
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.assignedTrainerId !== trainerProfile.id) {
      throw new ForbiddenError('Trainers can only access bookings explicitly assigned to them by Admin');
    }
    return sanitizeDetailForTrainer(toBookingDetailDto(detail));
  },

  async trainerRespond(
    bookingId: string,
    userId: string,
    input: {
      decision: 'ACCEPT' | 'REJECT' | 'SUGGEST_ALTERNATIVE_TIMING';
      reason?: string;
      remarksForAdmin?: string;
      suggestedSlots?: Array<{ date: string; startTime: string; endTime: string }>;
    },
  ) {
    const trainerProfile = await getTrainerProfileOrThrow(userId);
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.assignedTrainerId !== trainerProfile.id) {
      throw new ForbiddenError('Trainers can only respond to bookings assigned to them by Admin');
    }
    if (
      TERMINAL_BOOKING_STATUSES.includes(detail.status) ||
      detail.status === BookingStatus.CONFIRMED
    ) {
      throw new BadRequestError(`Cannot respond when booking status is ${detail.status}`);
    }
    if (
      detail.status === BookingStatus.ACCEPTED_BY_TRAINER ||
      detail.status === BookingStatus.REJECTED_BY_TRAINER
    ) {
      throw new BadRequestError(
        'Response has already been submitted for this assignment and is currently being processed by Admin.',
      );
    }

    const nextStatusMap: Record<typeof input.decision, BookingStatus> = {
      ACCEPT: BookingStatus.ACCEPTED_BY_TRAINER,
      REJECT: BookingStatus.REJECTED_BY_TRAINER,
      SUGGEST_ALTERNATIVE_TIMING: BookingStatus.PENDING_ADMIN_CONFIRMATION,
    };
    const nextStatus = nextStatusMap[input.decision];

    const updated = await prisma.$transaction(async (tx) => {
      await tx.bookingAssignment.updateMany({
        where: {
          bookingId,
          trainerProfileId: trainerProfile.id,
          status: BookingAssignmentStatus.PENDING,
        },
        data: {
          status:
            input.decision === 'REJECT'
              ? BookingAssignmentStatus.REJECTED
              : BookingAssignmentStatus.ACCEPTED,
          respondedAt: new Date(),
        },
      });

      await tx.bookingResponse.create({
        data: {
          bookingId,
          trainerProfileId: trainerProfile.id,
          decision: input.decision,
          reason: input.reason,
          suggestedDatesJson: input.suggestedSlots ? input.suggestedSlots : undefined,
          remarksForAdmin: input.remarksForAdmin,
        },
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: nextStatus },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: userId,
          actorRole: RoleCode.TRAINER,
          fromStatus: detail.status,
          toStatus: nextStatus,
          reason:
            input.reason ||
            input.remarksForAdmin ||
            `Trainer response: ${input.decision.replace(/_/g, ' ')}`,
          metadata: input.suggestedSlots ? { suggestedSlots: input.suggestedSlots } : undefined,
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    const notifType =
      input.decision === 'ACCEPT'
        ? NotificationType.TRAINER_ACCEPTED
        : input.decision === 'REJECT'
          ? NotificationType.TRAINER_REJECTED
          : NotificationType.ALTERNATIVE_TIMING_SUGGESTED;

    await notificationsService.notifyAdmins({
      type: notifType,
      title: `Trainer Response on ${updated.bookingNumber}`,
      message: `${updated.assignedTrainer?.user.fullName ?? 'Trainer'} responded: ${input.decision.replace(/_/g, ' ')}. ${input.reason ? `Reason: ${input.reason}` : ''}`,
      link: `/admin/bookings`,
    });

    return sanitizeDetailForTrainer(toBookingDetailDto(updated));
  },

  async executeCancellation(
    detail: NonNullable<Awaited<ReturnType<typeof bookingsRepository.findDetailById>>>,
    actorUserId: string,
    actorRole: RoleCode,
    reason: string,
  ) {
    if (TERMINAL_BOOKING_STATUSES.includes(detail.status)) {
      throw new BadRequestError(`Booking is already ${detail.status.toLowerCase()}`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, detail.id);
      const current = await tx.booking.findUniqueOrThrow({ where: { id: detail.id } });
      if (current.updatedAt.getTime() !== detail.updatedAt.getTime() || current.status !== detail.status) {
        throw new ConflictError('Booking changed. Refresh before cancelling.');
      }
      if (detail.assignedTrainerId) await lockTrainer(tx, detail.assignedTrainerId);
      // Release slot seats & batch seats ONLY if seats were reserved by confirmation
      if (detail.confirmation || detail.status === BookingStatus.CONFIRMED || detail.status === BookingStatus.RESCHEDULE_REQUESTED) {
        const slotIdToRelease = detail.confirmation?.availabilitySlotId ?? detail.availabilitySlotId;
        if (slotIdToRelease) {
          const slot = await tx.availabilitySlot.findUnique({ where: { id: slotIdToRelease } });
          if (slot) {
            const restoredBooked = Math.max(0, slot.bookedSeats - detail.learnersCount);
            await tx.availabilitySlot.update({
              where: { id: slot.id },
              data: {
                bookedSeats: restoredBooked,
                status:
                  slot.status === SlotStatus.FULL && restoredBooked < slot.totalCapacity
                    ? SlotStatus.AVAILABLE
                    : slot.status,
              },
            });
          }
        }

        const batchIdToRelease = detail.confirmation?.batchGroupId ?? detail.batchGroupId;
        if (batchIdToRelease) {
          const batch = await tx.batchGroup.findUnique({ where: { id: batchIdToRelease } });
          if (batch) {
            const restoredEnrolled = Math.max(0, batch.enrolledCount - detail.learnersCount);
            await tx.batchGroup.update({
              where: { id: batch.id },
              data: {
                enrolledCount: restoredEnrolled,
                status: restoredEnrolled < batch.maxBatchSize ? 'OPEN' : batch.status,
              },
            });
          }
        }

        await tx.bookingParticipant.updateMany({
          where: { bookingId: detail.id },
          data: { status: 'CANCELLED' },
        });
      }

      await tx.bookingAssignment.updateMany({
        where: { bookingId: detail.id, status: BookingAssignmentStatus.PENDING },
        data: { status: BookingAssignmentStatus.CANCELLED },
      });

      await tx.booking.update({
        where: { id: detail.id },
        data: {
          status: BookingStatus.CANCELLED,
          cancellationReason: reason,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: detail.id,
          actorUserId,
          actorRole,
          fromStatus: detail.status,
          toStatus: BookingStatus.CANCELLED,
          reason,
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: detail.id },
        include: bookingsRepository.DETAIL_INCLUDE,
      });
    });

    await Promise.all([
      updated.guestBooking ? emailGuestBooking(updated.sourceInquiry?.email,
        `Booking Cancelled (${updated.bookingNumber})`, `Your booking ${updated.bookingNumber} has been cancelled. Please contact the coordinator with any questions.`)
      : notificationsService.notifyUser({
        userId: updated.applicantUserId,
        email: updated.applicantUser.email,
        type: NotificationType.BOOKING_CANCELLED,
        title: `Booking Cancelled (${updated.bookingNumber})`,
        message: `Booking ${updated.bookingNumber} has been cancelled. Reason: ${reason}`,
        link: `/applicant/bookings`,
      }),
      ...(updated.assignedTrainer
        ? [
          notificationsService.notifyUser({
            userId: updated.assignedTrainer.userId,
            type: NotificationType.BOOKING_CANCELLED,
            title: `Assigned Booking Cancelled (${updated.bookingNumber})`,
            message: `Booking ${updated.bookingNumber} has been cancelled. Reason: ${reason}`,
            link: `/trainer/bookings`,
          }),
        ]
        : []),
    ]);

    const dto = toBookingDetailDto(updated);
    if (actorRole === RoleCode.APPLICANT) {
      return sanitizeDetailForApplicant(dto);
    }
    if (actorRole === RoleCode.TRAINER) {
      return sanitizeDetailForTrainer(dto);
    }
    return dto;
  },

  async adminUpdatePricing(
    bookingId: string,
    adminUserId: string,
    input: {
      finalFee: number;
      currency: string;
      trainerPayoutFee?: number;
      trainerPayoutCurrency?: string;
      notes?: string;
    },
  ) {
    const { updated, applicantFeeChanged } = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const detail = await tx.booking.findUnique({ where: { id: bookingId }, include: bookingsRepository.DETAIL_INCLUDE });
      if (!detail) throw new NotFoundError('Booking not found');
      if (TERMINAL_BOOKING_STATUSES.includes(detail.status)) {
        throw new BadRequestError(`Cannot update pricing when booking is ${detail.status}`);
      }
      const currentFee = detail.confirmation?.finalFee ?? detail.adminQuotedFee;
      const currentCurrency = detail.confirmation?.currency ?? detail.adminQuotedCurrency;
      const applicantFeeChanged = currentFee === null ||
        Number(currentFee) !== input.finalFee || currentCurrency !== input.currency;
      if (detail.coordinationMode && detail.confirmation && applicantFeeChanged) {
        throw new ConflictError('The confirmed applicant fee cannot be changed in this booking');
      }
      if (detail.confirmation && applicantFeeChanged && await tx.bookingPaymentReceipt.count({
        where: { bookingId, voidedAt: null },
      })) {
        throw new ConflictError('The booking fee cannot change while a payment is recorded');
      }
      const saved = readScheduleProposal(detail.scheduleProposal);
      const staleProposal = detail.coordinationMode && !detail.confirmation && applicantFeeChanged &&
        (saved?.status === 'PENDING' || saved?.status === 'ACCEPTED');

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          adminQuotedFee: input.finalFee,
          adminQuotedCurrency: input.currency,
          ...(staleProposal ? { scheduleProposal: { ...saved, status: 'STALE' } } : {}),
          ...(input.trainerPayoutFee !== undefined
            ? {
              trainerPayoutFee: input.trainerPayoutFee,
              trainerPayoutCurrency: input.trainerPayoutCurrency || input.currency,
            }
            : {}),
          ...(input.notes ? { adminNotes: input.notes } : {}),
        },
      });

      if (detail.confirmation) {
        await tx.bookingConfirmation.update({
          where: { id: detail.confirmation.id },
          data: {
            finalFee: input.finalFee,
            currency: input.currency,
          },
        });
      }

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: detail.status,
          toStatus: detail.status,
          reason:
            input.notes ||
            `Admin updated session pricing (Applicant Fee: ${input.currency} ${input.finalFee}${input.trainerPayoutFee !== undefined ? ` • Trainer Payout: ${input.trainerPayoutCurrency || input.currency} ${input.trainerPayoutFee}` : ''})`,
          metadata: {
            finalFee: input.finalFee,
            currency: input.currency,
            ...(input.trainerPayoutFee !== undefined
              ? {
                trainerPayoutFee: input.trainerPayoutFee,
                trainerPayoutCurrency: input.trainerPayoutCurrency || input.currency,
              }
              : {}),
          },
        },
      });

      return { updated: await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: bookingsRepository.DETAIL_INCLUDE,
      }), applicantFeeChanged };
    });

    await Promise.all([
      ...(applicantFeeChanged && !updated.guestBooking ? [notificationsService.notifyUser({
        userId: updated.applicantUserId,
        email: updated.applicantUser.email,
        type: NotificationType.BOOKING_UNDER_REVIEW,
        title: `Session Pricing Updated (${updated.bookingNumber})`,
        message: `Admin updated the session fee for ${updated.trainerSkill.skill.name}: ${input.currency} ${input.finalFee}. If you previously received a proposal, wait for the updated one before accepting.`,
        link: `/applicant/bookings`,
      })] : []),
      ...(input.trainerPayoutFee !== undefined && updated.assignedTrainer
        ? [
          notificationsService.notifyUser({
            userId: updated.assignedTrainer.userId,
            type: NotificationType.BOOKING_UNDER_REVIEW,
            title: `Trainer Payout Allocated (${updated.bookingNumber})`,
            message: `Admin finalized your session payout for ${updated.trainerSkill.skill.name}: ${input.trainerPayoutCurrency || input.currency} ${input.trainerPayoutFee}.`,
            link: `/trainer/bookings`,
          }),
        ]
        : []),
    ]);

    return toBookingDetailDto(updated);
  },

  async listApplicantMessages(bookingId: string, applicantUserId: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You do not have permission to access these messages');
    }
    const msgs = await bookingsRepository.findMessages(bookingId, BookingMessageChannel.APPLICANT_ADMIN);
    return msgs.map((m) => toBookingMessageDto(m, 'APPLICANT'));
  },

  async sendApplicantMessage(bookingId: string, applicantUserId: string, body: string) {
    assertNoDirectContactInfo(body);
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You do not own this booking');
    }

    const msg = await bookingsRepository.createMessage({
      bookingId,
      senderUserId: applicantUserId,
      senderRole: RoleCode.APPLICANT,
      channel: BookingMessageChannel.APPLICANT_ADMIN,
      body: body.trim(),
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.BOOKING_MESSAGE,
      title: `Applicant Message on ${detail.bookingNumber}`,
      message: `${detail.applicantUser.fullName}: "${body.trim().slice(0, 120)}"`,
      link: `/admin/bookings`,
    });

    return toBookingMessageDto(msg, 'APPLICANT');
  },

  async listTrainerMessages(bookingId: string, trainerUserId: string) {
    const trainerProfile = await getTrainerProfileOrThrow(trainerUserId);
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.assignedTrainerId !== trainerProfile.id) {
      throw new ForbiddenError('Trainers can only access messages on Admin-assigned bookings');
    }
    const msgs = await bookingsRepository.findMessages(bookingId, BookingMessageChannel.TRAINER_ADMIN);
    return msgs.map((m) => toBookingMessageDto(m, 'TRAINER'));
  },

  async sendTrainerMessage(bookingId: string, trainerUserId: string, body: string) {
    assertNoDirectContactInfo(body);
    const trainerProfile = await getTrainerProfileOrThrow(trainerUserId);
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    if (detail.assignedTrainerId !== trainerProfile.id) {
      throw new ForbiddenError('Trainers can only send messages on Admin-assigned bookings');
    }

    const msg = await bookingsRepository.createMessage({
      bookingId,
      senderUserId: trainerUserId,
      senderRole: RoleCode.TRAINER,
      channel: BookingMessageChannel.TRAINER_ADMIN,
      body: body.trim(),
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.BOOKING_MESSAGE,
      title: `Trainer Message on ${detail.bookingNumber}`,
      message: `${detail.assignedTrainer?.user.fullName ?? 'Trainer'}: "${body.trim().slice(0, 120)}"`,
      link: `/admin/bookings`,
    });

    return toBookingMessageDto(msg, 'TRAINER');
  },

  async adminListBookingMessages(bookingId: string) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');
    const msgs = await bookingsRepository.findMessages(bookingId);
    return {
      applicantChannel: msgs
        .filter((m) => m.channel === BookingMessageChannel.APPLICANT_ADMIN)
        .map((m) => toBookingMessageDto(m, 'ADMIN')),
      trainerChannel: msgs
        .filter((m) => m.channel === BookingMessageChannel.TRAINER_ADMIN)
        .map((m) => toBookingMessageDto(m, 'ADMIN')),
    };
  },

  async adminSendMessage(
    bookingId: string,
    adminUserId: string,
    input: { channel: BookingMessageChannel; body: string; relayedFromId?: string },
  ) {
    const detail = await bookingsRepository.findDetailById(bookingId);
    if (!detail) throw new NotFoundError('Booking not found');

    if (input.channel === BookingMessageChannel.TRAINER_ADMIN && !detail.assignedTrainer) {
      throw new BadRequestError('Assign a trainer before sending a message on the Trainer channel');
    }

    const msg = await bookingsRepository.createMessage({
      bookingId,
      senderUserId: adminUserId,
      senderRole: RoleCode.ADMIN,
      channel: input.channel,
      body: input.body.trim(),
      relayedFromId: input.relayedFromId,
    });

    if (input.channel === BookingMessageChannel.APPLICANT_ADMIN) {
      await notificationsService.notifyUser({
        userId: detail.applicantUserId,
        email: detail.applicantUser.email,
        type: NotificationType.BOOKING_MESSAGE,
        title: `Coordinator Update (${detail.bookingNumber})`,
        message: input.body.trim(),
        link: `/applicant/bookings`,
      });
    } else if (detail.assignedTrainer) {
      await notificationsService.notifyUser({
        userId: detail.assignedTrainer.userId,
        type: NotificationType.BOOKING_MESSAGE,
        title: `Coordinator Update (${detail.bookingNumber})`,
        message: input.body.trim(),
        link: `/trainer/bookings`,
      });
    }

    return toBookingMessageDto(msg, 'ADMIN');
  },
};
