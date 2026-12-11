import {
  BookingStatus,
  CorporateDeliveryMode,
  CorporateQuotationStatus,
  CorporateRequestStatus,
  CorporateShortlistStatus,
  NotificationType,
  Prisma,
  RoleCode,
  TrainingMode,
  TrainingType,
} from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors';
import {
  formatUtcDateOnly,
  localDateTimeToUtc,
  parseUtcDateOnly,
} from '../../common/utils/timezone.utils';
import { prisma } from '../../config/database';
import { bookingsRepository } from '../bookings/bookings.repository';
import { notificationsService } from '../notifications';
import { getTrainerProfileOrThrow } from '../trainer/trainer.shared';
import {
  CORPORATE_REFERENCE_PREFIX,
  QUOTATABLE_REQUEST_STATUSES,
  QUOTATION_NUMBER_PREFIX,
} from './corporate.constants';
import {
  toCorporateClientDto,
  toCorporateRequestDetailDto,
  toCorporateRequestSummaryDto,
  toQuotationDto,
  toShortlistDto,
  toTrainerCorporateInquiryDto,
} from './corporate.mapper';
import { corporateRepository } from './corporate.repository';
import {
  CreateCorporateQuotationInput,
  CreateCorporateRequestInput,
  FinalizeCorporateBookingInput,
  ListCorporateRequestsFilter,
  QuotationDecisionInput,
  QuotationLineItem,
  ShortlistTrainersInput,
  TrainerCorporateInquiriesFilter,
  TrainerCorporateResponseInput,
} from './corporate.types';

const mapDeliveryModeToTrainingMode = (mode: CorporateDeliveryMode): TrainingMode => {
  switch (mode) {
    case CorporateDeliveryMode.ONLINE:
      return TrainingMode.ONLINE;
    case CorporateDeliveryMode.ONSITE:
    case CorporateDeliveryMode.HYBRID:
      return TrainingMode.OFFLINE;
  }
};

const nextReferenceCode = async (): Promise<string> => {
  const year = new Date().getUTCFullYear();
  const prefix = `${CORPORATE_REFERENCE_PREFIX}-${year}-`;
  const existing = await corporateRepository.countRequestsByPrefix(prefix);
  return `${prefix}${String(existing + 1).padStart(5, '0')}`;
};

const nextQuotationNumber = async (): Promise<string> => {
  const year = new Date().getUTCFullYear();
  const prefix = `${QUOTATION_NUMBER_PREFIX}-${year}-`;
  const existing = await corporateRepository.countQuotationsByPrefix(prefix);
  return `${prefix}${String(existing + 1).padStart(5, '0')}`;
};

const nextBookingNumber = async (): Promise<string> => {
  const year = new Date().getUTCFullYear();
  const prefix = `MT-${year}-`;
  const existing = await bookingsRepository.countByPrefix(prefix);
  return `${prefix}${String(existing + 1).padStart(5, '0')}`;
};

export const corporateService = {
  async createRequest(applicantUserId: string, input: CreateCorporateRequestInput) {
    const referenceCode = await nextReferenceCode();
    const startDateObj = parseUtcDateOnly(input.preferredStartDate);
    const endDateObj = input.preferredEndDate ? parseUtcDateOnly(input.preferredEndDate) : null;

    const created = await prisma.$transaction(async (tx) => {
      const client = await tx.corporateClient.upsert({
        where: {
          applicantUserId_companyName: {
            applicantUserId,
            companyName: input.companyName,
          },
        },
        update: {
          contactPersonName: input.contactPersonName,
          contactEmail: input.contactEmail,
          contactPhone: input.contactPhone,
          billingAddress: input.billingAddress,
          gstOrTaxId: input.gstOrTaxId,
        },
        create: {
          applicantUserId,
          companyName: input.companyName,
          contactPersonName: input.contactPersonName,
          contactEmail: input.contactEmail,
          contactPhone: input.contactPhone,
          billingAddress: input.billingAddress,
          gstOrTaxId: input.gstOrTaxId,
        },
      });

      return tx.corporateTrainingRequest.create({
        data: {
          referenceCode,
          corporateClientId: client.id,
          applicantUserId,
          technologyScope: input.technologyScope,
          trainingObjectives: input.trainingObjectives,
          participantCount: input.participantCount,
          deliveryMode: input.deliveryMode,
          preferredStartDate: startDateObj,
          preferredEndDate: endDateObj,
          preferredStartTime: input.preferredStartTime,
          preferredEndTime: input.preferredEndTime,
          applicantTimezone: input.applicantTimezone,
          durationHours: input.durationHours,
          durationDays: input.durationDays,
          locationCity: input.locationCity,
          locationVenue: input.locationVenue,
          status: CorporateRequestStatus.SUBMITTED,
        },
        include: corporateRepository.DETAIL_INCLUDE,
      });
    });

    await Promise.all([
      notificationsService.notifyAdmins({
        type: NotificationType.CORPORATE_REQUEST_SUBMITTED,
        title: `New Corporate Training Request (${created.referenceCode})`,
        message: `${input.companyName} requested ${input.technologyScope} for ${input.participantCount} team members (${input.deliveryMode}).`,
        link: '/admin/corporate',
      }),
      notificationsService.notifyUser({
        userId: applicantUserId,
        email: input.contactEmail,
        type: NotificationType.CORPORATE_REQUEST_SUBMITTED,
        title: `Corporate Inquiry Received (${created.referenceCode})`,
        message: `Thank you! Our team has received ${created.referenceCode} for ${input.companyName} and will shortlist verified trainers and prepare a formal quotation.`,
        link: '/applicant/corporate',
      }),
    ]);

    return toCorporateRequestDetailDto(created, 'APPLICANT');
  },

  async listApplicantRequests(applicantUserId: string, filter: ListCorporateRequestsFilter) {
    const { items, total } = await corporateRepository.findApplicantRequests(applicantUserId, filter);
    return {
      items: items.map(toCorporateRequestSummaryDto),
      total,
    };
  },

  async getApplicantRequestDetail(requestId: string, applicantUserId: string) {
    const detail = await corporateRepository.findDetailById(requestId);
    if (!detail) throw new NotFoundError('Corporate training request not found');
    if (detail.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You do not have permission to view this corporate request');
    }
    return toCorporateRequestDetailDto(detail, 'APPLICANT');
  },

  async decideQuotation(quoteId: string, applicantUserId: string, input: QuotationDecisionInput) {
    const quotation = await corporateRepository.findQuotationWithRequest(quoteId);
    if (!quotation) throw new NotFoundError('Corporate quotation not found');

    if (quotation.corporateRequest.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You do not have permission to respond to this quotation');
    }

    if (quotation.status !== CorporateQuotationStatus.SENT) {
      throw new BadRequestError(
        `Quotation ${quotation.quotationNumber} has already been ${quotation.status.toLowerCase()}`,
      );
    }

    const accepted = input.decision === 'ACCEPT';
    const nextQuoteStatus = accepted
      ? CorporateQuotationStatus.ACCEPTED
      : CorporateQuotationStatus.DECLINED;
    const nextRequestStatus = accepted
      ? CorporateRequestStatus.PROPOSAL_ACCEPTED
      : CorporateRequestStatus.PROPOSAL_DECLINED;

    const updatedQuote = await prisma.$transaction(async (tx) => {
      const updated = await tx.corporateQuotation.update({
        where: { id: quoteId },
        data: {
          status: nextQuoteStatus,
          decidedAt: new Date(),
          decisionRemarks: input.remarks,
        },
        include: { createdByUser: { select: { fullName: true } } },
      });

      await tx.corporateTrainingRequest.update({
        where: { id: quotation.corporateRequestId },
        data: { status: nextRequestStatus },
      });

      return updated;
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.CORPORATE_QUOTATION_DECIDED,
      title: `Corporate Quotation ${accepted ? 'Accepted' : 'Declined'} (${quotation.quotationNumber})`,
      message: `${quotation.corporateRequest.corporateClient.companyName} ${accepted ? 'accepted' : 'declined'} ${quotation.quotationNumber} (${quotation.currency} ${quotation.totalAmount.toLocaleString()}).`,
      link: '/admin/corporate',
    });

    return toQuotationDto(updatedQuote);
  },

  async listTrainerInquiries(trainerUserId: string, filter: TrainerCorporateInquiriesFilter) {
    const trainer = await getTrainerProfileOrThrow(trainerUserId);
    const { items, total } = await corporateRepository.findTrainerInquiries(trainer.id, filter);
    return {
      items: items.map(toTrainerCorporateInquiryDto),
      total,
    };
  },

  async respondToTrainerInquiry(
    shortlistId: string,
    trainerUserId: string,
    input: TrainerCorporateResponseInput,
  ) {
    const trainer = await getTrainerProfileOrThrow(trainerUserId);
    const shortlist = await corporateRepository.findShortlistEntryById(shortlistId);
    if (!shortlist) throw new NotFoundError('Corporate trainer inquiry not found');

    if (shortlist.trainerProfileId !== trainer.id) {
      throw new ForbiddenError('You can only respond to corporate inquiries forwarded to you');
    }

    if (shortlist.status === CorporateShortlistStatus.SELECTED) {
      throw new BadRequestError('This corporate inquiry has already been finalized');
    }

    const updated = await prisma.corporateTrainerShortlist.update({
      where: { id: shortlistId },
      data: {
        status: input.available
          ? CorporateShortlistStatus.TRAINER_AVAILABLE
          : CorporateShortlistStatus.TRAINER_DECLINED,
        trainerProposedFee:
          input.trainerProposedFee !== undefined ? input.trainerProposedFee : shortlist.trainerProposedFee,
        currency: input.currency || shortlist.currency || 'INR',
        trainerResponseNote: input.responseNote,
        respondedAt: new Date(),
      },
      include: { corporateRequest: true },
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.CORPORATE_INQUIRY_FORWARDED,
      title: `Trainer Corporate Response (${updated.corporateRequest.referenceCode})`,
      message: `${shortlist.trainerProfile.user.fullName} marked themselves as ${input.available ? 'Available' : 'Unavailable'}${input.trainerProposedFee !== undefined ? ` (Proposed payout: ${updated.currency} ${input.trainerProposedFee.toLocaleString()})` : ''}.`,
      link: '/admin/corporate',
    });

    return toTrainerCorporateInquiryDto(updated);
  },

  async adminListOrganizations(page: number, limit: number, search?: string) {
    const { items, total } = await corporateRepository.findAdminOrganizations(page, limit, search);
    return {
      items: items.map(toCorporateClientDto),
      total,
    };
  },

  async adminListRequests(filter: ListCorporateRequestsFilter) {
    const { items, total } = await corporateRepository.findAdminRequests(filter);
    return {
      items: items.map(toCorporateRequestSummaryDto),
      total,
    };
  },

  async adminGetRequestDetail(requestId: string) {
    const detail = await corporateRepository.findDetailById(requestId);
    if (!detail) throw new NotFoundError('Corporate training request not found');
    return toCorporateRequestDetailDto(detail, 'ADMIN');
  },

  async adminShortlistTrainers(
    requestId: string,
    adminUserId: string,
    input: ShortlistTrainersInput,
  ) {
    const detail = await corporateRepository.findDetailById(requestId);
    if (!detail) throw new NotFoundError('Corporate training request not found');

    if (
      detail.status === CorporateRequestStatus.BOOKING_CONFIRMED ||
      detail.status === CorporateRequestStatus.CANCELLED
    ) {
      throw new BadRequestError(`Cannot shortlist trainers when request is ${detail.status}`);
    }

    const uniqueIds = Array.from(new Set(input.trainerProfileIds));
    const verifiedTrainers = await corporateRepository.findVerifiedTrainersByIds(uniqueIds);
    if (verifiedTrainers.length !== uniqueIds.length) {
      throw new BadRequestError('One or more selected trainers are not approved or active');
    }

    const createdShortlists = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const trainer of verifiedTrainers) {
        const entry = await tx.corporateTrainerShortlist.upsert({
          where: {
            corporateRequestId_trainerProfileId: {
              corporateRequestId: requestId,
              trainerProfileId: trainer.id,
            },
          },
          update: {
            inquiryNotes: input.inquiryNotes,
          },
          create: {
            corporateRequestId: requestId,
            trainerProfileId: trainer.id,
            status: CorporateShortlistStatus.INQUIRY_SENT,
            inquiryNotes: input.inquiryNotes,
          },
          include: {
            trainerProfile: { include: { user: { select: { id: true, fullName: true, email: true } } } },
          },
        });
        results.push(entry);
      }

      if (detail.status === CorporateRequestStatus.SUBMITTED) {
        await tx.corporateTrainingRequest.update({
          where: { id: requestId },
          data: { status: CorporateRequestStatus.SHORTLISTING },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'CORPORATE_SHORTLIST_TRAINERS',
          targetEntity: 'CorporateTrainingRequest',
          targetId: requestId,
          metadata: { trainerProfileIds: uniqueIds },
        },
      });

      return results;
    });

    await Promise.all(
      verifiedTrainers.map((trainer) =>
        notificationsService.notifyUser({
          userId: trainer.user.id,
          email: trainer.user.email,
          type: NotificationType.CORPORATE_INQUIRY_FORWARDED,
          title: `Corporate Training Inquiry (${detail.referenceCode})`,
          message: `Admin shortlisted you for a ${detail.participantCount}-learner corporate batch (${detail.technologyScope}, ${detail.deliveryMode}, ${formatUtcDateOnly(detail.preferredStartDate)}). Confirm your availability & payout rate in Corporate Inquiries.`,
          link: '/trainer/corporate-inquiries',
        }),
      ),
    );

    return createdShortlists.map((s) => toShortlistDto(s, true));
  },

  async adminSendQuotation(
    requestId: string,
    adminUserId: string,
    input: CreateCorporateQuotationInput,
  ) {
    const detail = await corporateRepository.findDetailById(requestId);
    if (!detail) throw new NotFoundError('Corporate training request not found');

    if (!QUOTATABLE_REQUEST_STATUSES.includes(detail.status)) {
      throw new BadRequestError(`Cannot issue a quotation while request is ${detail.status}`);
    }

    const lineItems: QuotationLineItem[] = input.lineItems.map((item) => ({
      label: item.label,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.quantity * item.unitPrice,
    }));

    const subtotalAmount = lineItems.reduce((sum, item) => sum + item.lineTotal, 0);
    const totalAmount = subtotalAmount + input.taxAmount;
    const validUntilObj = parseUtcDateOnly(input.validUntil);
    const quotationNumber = await nextQuotationNumber();
    const versionCount = await corporateRepository.countQuotationsForRequest(requestId);

    const createdQuote = await prisma.$transaction(async (tx) => {
      await tx.corporateQuotation.updateMany({
        where: {
          corporateRequestId: requestId,
          status: CorporateQuotationStatus.SENT,
        },
        data: { status: CorporateQuotationStatus.EXPIRED },
      });

      const created = await tx.corporateQuotation.create({
        data: {
          quotationNumber,
          corporateRequestId: requestId,
          version: versionCount + 1,
          title: input.title,
          lineItems: lineItems as unknown as Prisma.InputJsonValue,
          subtotalAmount,
          taxAmount: input.taxAmount,
          totalAmount,
          currency: input.currency.toUpperCase(),
          validUntil: validUntilObj,
          termsAndConditions: input.termsAndConditions,
          status: CorporateQuotationStatus.SENT,
          createdByUserId: adminUserId,
          sentAt: new Date(),
        },
        include: { createdByUser: { select: { fullName: true } } },
      });

      await tx.corporateTrainingRequest.update({
        where: { id: requestId },
        data: { status: CorporateRequestStatus.QUOTED },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'CORPORATE_QUOTATION_SENT',
          targetEntity: 'CorporateQuotation',
          targetId: created.id,
          metadata: { quotationNumber, totalAmount, currency: created.currency },
        },
      });

      return created;
    });

    await notificationsService.notifyUser({
      userId: detail.applicantUserId,
      email: detail.corporateClient.contactEmail,
      type: NotificationType.CORPORATE_QUOTATION_SENT,
      title: `Official Corporate Quotation Ready (${createdQuote.quotationNumber})`,
      message: `Quotation ${createdQuote.quotationNumber} (${createdQuote.currency} ${createdQuote.totalAmount.toLocaleString()}) for ${detail.referenceCode} is ready for your review in the Corporate Portal.`,
      link: '/applicant/corporate',
    });

    return toQuotationDto(createdQuote);
  },

  async adminFinalizeBooking(
    requestId: string,
    adminUserId: string,
    input: FinalizeCorporateBookingInput,
  ) {
    const detail = await corporateRepository.findDetailById(requestId);
    if (!detail) throw new NotFoundError('Corporate training request not found');

    if (detail.status !== CorporateRequestStatus.PROPOSAL_ACCEPTED) {
      throw new BadRequestError(
        'Corporate quotation proposal must be accepted before finalizing the trainer and booking',
      );
    }

    if (detail.bookingId) {
      throw new ConflictError('Corporate booking has already been finalized for this request');
    }

    const shortlistEntry = detail.shortlists.find(
      (s) => s.trainerProfileId === input.trainerProfileId,
    );
    if (!shortlistEntry) {
      throw new BadRequestError(
        'Selected trainer must be shortlisted on this corporate training request first',
      );
    }

    const trainers = await corporateRepository.findVerifiedTrainersByIds([input.trainerProfileId]);
    const selectedTrainer = trainers[0];
    if (!selectedTrainer) {
      throw new BadRequestError('Selected trainer is not approved and active');
    }

    let resolvedSkill = input.trainerSkillId
      ? selectedTrainer.skills.find((ts) => ts.id === input.trainerSkillId)
      : undefined;

    if (!resolvedSkill) {
      const scopeLower = detail.technologyScope.toLowerCase();
      resolvedSkill =
        selectedTrainer.skills.find((ts) =>
          scopeLower.includes(ts.skill.name.toLowerCase()),
        ) ?? selectedTrainer.skills[0];
    }

    if (!resolvedSkill) {
      throw new BadRequestError(
        'Selected trainer has no configured skills to link to the corporate booking',
      );
    }

    const acceptedQuotation = detail.quotations.find(
      (q) => q.status === CorporateQuotationStatus.ACCEPTED,
    );
    const confirmedDateStr =
      input.confirmedStartDate ?? formatUtcDateOnly(detail.preferredStartDate);
    const confirmedStart = input.confirmedStartTime ?? detail.preferredStartTime;
    const confirmedEnd = input.confirmedEndTime ?? detail.preferredEndTime;
    const confirmedDateObj = parseUtcDateOnly(confirmedDateStr);
    const confirmedStartUtc = localDateTimeToUtc(
      confirmedDateStr,
      confirmedStart,
      detail.applicantTimezone,
    );
    const confirmedEndUtc = localDateTimeToUtc(
      confirmedDateStr,
      confirmedEnd,
      detail.applicantTimezone,
    );

    const bookingNumber = await nextBookingNumber();
    const quotedTotal = acceptedQuotation ? acceptedQuotation.totalAmount : null;
    const quotedCurrency = acceptedQuotation ? acceptedQuotation.currency : 'INR';
    const trainerPayout =
      input.trainerPayoutFee !== undefined
        ? input.trainerPayoutFee
        : shortlistEntry.trainerProposedFee;
    const payoutCurrency =
      input.trainerPayoutCurrency || shortlistEntry.currency || quotedCurrency;

    const finalized = await prisma.$transaction(async (tx) => {
      const overlapping = await bookingsRepository.findOverlappingConfirmedBooking(
        selectedTrainer.id,
        confirmedStartUtc,
        confirmedEndUtc,
        undefined,
        tx,
      );
      if (overlapping) {
        throw new ConflictError(
          `Schedule conflict: trainer already has confirmed booking ${overlapping.bookingNumber} during ${confirmedDateStr} ${confirmedStart}–${confirmedEnd}`,
        );
      }

      const booking = await tx.booking.create({
        data: {
          bookingNumber,
          applicantUserId: detail.applicantUserId,
          requestedTrainerId: selectedTrainer.id,
          assignedTrainerId: selectedTrainer.id,
          trainerSkillId: resolvedSkill.id,
          trainingMode: mapDeliveryModeToTrainingMode(detail.deliveryMode),
          trainingType: TrainingType.CORPORATE,
          preferredDate: confirmedDateObj,
          preferredStartTime: confirmedStart,
          preferredEndTime: confirmedEnd,
          preferredStartUtc: confirmedStartUtc,
          preferredEndUtc: confirmedEndUtc,
          confirmedDate: confirmedDateObj,
          confirmedStartTime: confirmedStart,
          confirmedEndTime: confirmedEnd,
          confirmedStartUtc,
          confirmedEndUtc,
          timeZone: detail.applicantTimezone,
          learnersCount: detail.participantCount,
          learningGoals: `${detail.corporateClient.companyName}: ${detail.technologyScope}`,
          applicantNotes: detail.trainingObjectives,
          adminNotes: input.adminNotes,
          meetingLinkOrVenue: input.meetingLinkOrVenue || detail.locationVenue,
          adminQuotedFee: quotedTotal,
          adminQuotedCurrency: quotedCurrency,
          trainerPayoutFee: trainerPayout,
          trainerPayoutCurrency: payoutCurrency,
          status: BookingStatus.CONFIRMED,
        },
      });

      await tx.bookingConfirmation.create({
        data: {
          bookingId: booking.id,
          confirmedById: adminUserId,
          confirmedDate: confirmedDateObj,
          confirmedStartTime: confirmedStart,
          confirmedEndTime: confirmedEnd,
          timeZone: detail.applicantTimezone,
          meetingLinkOrVenue: input.meetingLinkOrVenue || detail.locationVenue,
          finalFee: quotedTotal ?? 0,
          currency: quotedCurrency,
        },
      });

      await tx.bookingParticipant.create({
        data: {
          bookingId: booking.id,
          applicantUserId: detail.applicantUserId,
          participantName: `${detail.corporateClient.companyName} (${detail.corporateClient.contactPersonName})`,
          participantEmail: detail.corporateClient.contactEmail,
          seatsReserved: detail.participantCount,
          status: 'CONFIRMED',
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          actorUserId: adminUserId,
          actorRole: RoleCode.ADMIN,
          fromStatus: null,
          toStatus: BookingStatus.CONFIRMED,
          reason: `Finalized corporate request ${detail.referenceCode}`,
          metadata: { corporateRequestId: requestId },
        },
      });

      await tx.corporateTrainerShortlist.update({
        where: { id: shortlistEntry.id },
        data: { status: CorporateShortlistStatus.SELECTED },
      });

      await tx.corporateTrainingRequest.update({
        where: { id: requestId },
        data: {
          status: CorporateRequestStatus.BOOKING_CONFIRMED,
          selectedTrainerProfileId: selectedTrainer.id,
          bookingId: booking.id,
          adminNotes: input.adminNotes ?? detail.adminNotes,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'CORPORATE_BOOKING_FINALIZED',
          targetEntity: 'CorporateTrainingRequest',
          targetId: requestId,
          metadata: {
            bookingId: booking.id,
            bookingNumber: booking.bookingNumber,
            selectedTrainerProfileId: selectedTrainer.id,
          },
        },
      });

      return booking;
    });

    await Promise.all([
      notificationsService.notifyUser({
        userId: detail.applicantUserId,
        email: detail.corporateClient.contactEmail,
        type: NotificationType.CORPORATE_BOOKING_CONFIRMED,
        title: `Corporate Booking Confirmed (${finalized.bookingNumber})`,
        message: `Your corporate program ${detail.referenceCode} (${detail.technologyScope}) is confirmed with ${selectedTrainer.user.fullName} starting ${confirmedDateStr} (${confirmedStart}–${confirmedEnd} ${detail.applicantTimezone}).`,
        link: '/applicant/corporate',
      }),
      notificationsService.notifyUser({
        userId: selectedTrainer.user.id,
        email: selectedTrainer.user.email,
        type: NotificationType.CORPORATE_BOOKING_CONFIRMED,
        title: `Confirmed Corporate Cohort (${finalized.bookingNumber})`,
        message: `Admin finalized corporate program ${detail.referenceCode} (${detail.participantCount} learners, ${confirmedDateStr} ${confirmedStart}–${confirmedEnd}). View schedule in My Sessions.`,
        link: '/trainer/sessions',
      }),
    ]);

    const refreshed = await corporateRepository.findDetailById(requestId);
    return toCorporateRequestDetailDto(refreshed!, 'ADMIN');
  },
};
