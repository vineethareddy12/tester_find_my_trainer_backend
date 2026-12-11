import { ApprovalStatus, BookingMessageChannel, BookingStatus, Prisma, TrainerAccountStatus, UserStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { BookingsPrismaModels } from './bookings.model';
import { ADMIN_QUEUE_STATUS_MAP } from './bookings.constants';
import {
  AdminBookingsFilter,
  ApplicantBookingsFilter,
  TrainerBookingsFilter,
  TrainerSessionsFilter,
} from './bookings.types';
import { BookingDetailRecord, BookingSummaryRecord } from './bookings.mapper';

const SUMMARY_INCLUDE = {
  applicantUser: { select: { id: true, fullName: true, email: true } },
  sourceInquiry: { select: { id: true, email: true } },
  requestedTrainer: { include: { user: { select: { fullName: true } } } },
  assignedTrainer: { include: { user: { select: { fullName: true } } } },
  trainerSkill: { include: { skill: { select: { name: true } } } },
  trainingOffering: { select: { id: true, title: true, price: true, currency: true } },
} satisfies Prisma.BookingInclude;

const DETAIL_INCLUDE = {
  ...SUMMARY_INCLUDE,
  confirmation: true,
  assignments: {
    include: { trainerProfile: { include: { user: { select: { fullName: true } } } } },
    orderBy: { assignedAt: 'desc' },
  },
  responses: {
    include: { trainerProfile: { include: { user: { select: { fullName: true } } } } },
    orderBy: { createdAt: 'desc' },
  },
  statusHistory: {
    include: { actorUser: { select: { fullName: true } } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.BookingInclude;

export const bookingsRepository = {
  SUMMARY_INCLUDE,
  DETAIL_INCLUDE,

  async findPublishedTrainerSkill(trainerId: string, trainerSkillId: string) {
    return BookingsPrismaModels.trainerSkill.findFirst({
      where: {
        id: trainerSkillId,
        trainerProfileId: trainerId,
        trainerProfile: {
          accountStatus: TrainerAccountStatus.APPROVED,
          profileApprovalStatus: ApprovalStatus.APPROVED,
          isPublished: true,
          user: { status: UserStatus.ACTIVE },
        },
      },
      include: {
        skill: true,
        trainerProfile: { include: { user: { select: { id: true, fullName: true, email: true } } } },
      },
    });
  },

  async findTrainerBasic(trainerId: string) {
    return BookingsPrismaModels.trainerProfile.findFirst({
      where: {
        id: trainerId,
        accountStatus: TrainerAccountStatus.APPROVED,
        user: { status: UserStatus.ACTIVE },
      },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
  },

  async findActiveOffering(offeringId: string, trainerProfileId: string) {
    return BookingsPrismaModels.trainingOffering.findFirst({
      where: { id: offeringId, trainerProfileId, isActive: true },
    });
  },

  async findSlotById(slotId: string) {
    return BookingsPrismaModels.availabilitySlot.findUnique({ where: { id: slotId } });
  },

  async countByPrefix(prefix: string): Promise<number> {
    return BookingsPrismaModels.booking.count({
      where: { bookingNumber: { startsWith: prefix } },
    });
  },

  async findDetailById(id: string): Promise<BookingDetailRecord | null> {
    return BookingsPrismaModels.booking.findUnique({
      where: { id },
      include: DETAIL_INCLUDE,
    });
  },

  async findManyApplicant(
    filter: ApplicantBookingsFilter,
  ): Promise<{ items: BookingSummaryRecord[]; total: number }> {
    const where: Prisma.BookingWhereInput = {
      applicantUserId: filter.applicantUserId,
      ...(filter.status === 'IN_PROGRESS'
        ? {
            status: {
              in: [
                BookingStatus.REQUESTED,
                BookingStatus.UNDER_ADMIN_REVIEW,
                BookingStatus.ASSIGNED_TO_TRAINER,
                BookingStatus.ACCEPTED_BY_TRAINER,
                BookingStatus.REJECTED_BY_TRAINER,
                BookingStatus.PENDING_ADMIN_CONFIRMATION,
                BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED,
              ],
            },
          }
        : filter.status
          ? { status: filter.status }
          : {}),
    };

    const [items, total] = await Promise.all([
      BookingsPrismaModels.booking.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      BookingsPrismaModels.booking.count({ where }),
    ]);
    return { items, total };
  },

  async findManyAdmin(
    filter: AdminBookingsFilter,
  ): Promise<{ items: BookingSummaryRecord[]; total: number }> {
    const queueStatuses = filter.queue ? ADMIN_QUEUE_STATUS_MAP[filter.queue] : null;
    const where: Prisma.BookingWhereInput = {
      ...(filter.status
        ? { status: filter.status }
        : queueStatuses
          ? { status: { in: queueStatuses } }
          : {}),
      ...(filter.trainerId
        ? {
            OR: [{ requestedTrainerId: filter.trainerId }, { assignedTrainerId: filter.trainerId }],
          }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { bookingNumber: { contains: filter.search, mode: 'insensitive' } },
              { applicantUser: { fullName: { contains: filter.search, mode: 'insensitive' } } },
              { applicantUser: { email: { contains: filter.search, mode: 'insensitive' } } },
            { sourceInquiry: { email: { contains: filter.search, mode: 'insensitive' } } },
              { trainerSkill: { skill: { name: { contains: filter.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      BookingsPrismaModels.booking.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      BookingsPrismaModels.booking.count({ where }),
    ]);

    return { items, total };
  },

  async findManyTrainerAssigned(
    trainerProfileId: string,
    filter: TrainerBookingsFilter,
  ): Promise<{ items: BookingSummaryRecord[]; total: number }> {
    const tabStatuses: Record<NonNullable<TrainerBookingsFilter['tab']>, BookingStatus[] | null> = {
      ALL: [
        BookingStatus.ASSIGNED_TO_TRAINER,
        BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED,
        BookingStatus.ACCEPTED_BY_TRAINER,
        BookingStatus.REJECTED_BY_TRAINER,
        BookingStatus.PENDING_ADMIN_CONFIRMATION,
      ],
      NEW_ASSIGNED: [BookingStatus.ASSIGNED_TO_TRAINER, BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED],
      AWAITING_RESPONSE: [BookingStatus.ASSIGNED_TO_TRAINER, BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED],
      ACCEPTED: [BookingStatus.ACCEPTED_BY_TRAINER],
      REJECTED: [BookingStatus.REJECTED_BY_TRAINER],
      ALTERNATIVE_TIMING: [BookingStatus.PENDING_ADMIN_CONFIRMATION],
    };

    const statuses = tabStatuses[filter.tab ?? 'ALL'];
    const where: Prisma.BookingWhereInput = {
      assignedTrainerId: trainerProfileId,
      ...(statuses ? { status: { in: statuses } } : {}),
    };

    const [items, total] = await Promise.all([
      BookingsPrismaModels.booking.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: { updatedAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      BookingsPrismaModels.booking.count({ where }),
    ]);

    return { items, total };
  },

  async findManyTrainerSessions(
    trainerProfileId: string,
    filter: TrainerSessionsFilter,
  ): Promise<{ items: BookingSummaryRecord[]; total: number }> {
    const tabStatuses: Record<NonNullable<TrainerSessionsFilter['tab']>, BookingStatus[]> = {
      UPCOMING_CONFIRMED: [BookingStatus.CONFIRMED, BookingStatus.RESCHEDULE_REQUESTED],
      COMPLETED: [BookingStatus.COMPLETED],
      CANCELLED: [BookingStatus.CANCELLED],
      ALL: [BookingStatus.CONFIRMED, BookingStatus.RESCHEDULE_REQUESTED, BookingStatus.COMPLETED, BookingStatus.CANCELLED],
    };

    const where: Prisma.BookingWhereInput = {
      assignedTrainerId: trainerProfileId,
      status: { in: tabStatuses[filter.tab ?? 'UPCOMING_CONFIRMED'] },
      OR: [{ coordinationMode: false }, { confirmedDate: { not: null } }],
    };

    const [items, total] = await Promise.all([
      BookingsPrismaModels.booking.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: [{ confirmedDate: 'asc' }, { createdAt: 'desc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      BookingsPrismaModels.booking.count({ where }),
    ]);

    return { items, total };
  },

  async findOverlappingConfirmedBooking(
    trainerProfileId: string,
    startUtc: Date,
    endUtc: Date,
    excludeBookingId?: string,
    tx: Prisma.TransactionClient = prisma,
  ) {
    return tx.booking.findFirst({
      where: {
        assignedTrainerId: trainerProfileId,
        status: { in: [BookingStatus.CONFIRMED, BookingStatus.RESCHEDULE_REQUESTED] },
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        confirmedStartUtc: { lt: endUtc },
        confirmedEndUtc: { gt: startUtc },
      },
      select: { id: true, bookingNumber: true, confirmedDate: true, confirmedStartTime: true, confirmedEndTime: true },
    });
  },

  async findMessages(bookingId: string, channel?: BookingMessageChannel) {
    return BookingsPrismaModels.bookingMessage.findMany({
      where: {
        bookingId,
        ...(channel ? { channel } : {}),
      },
      include: {
        senderUser: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  },

  async createMessage(data: {
    bookingId: string;
    senderUserId: string;
    senderRole: 'ADMIN' | 'TRAINER' | 'APPLICANT';
    channel: BookingMessageChannel;
    body: string;
    relayedFromId?: string;
  }) {
    return BookingsPrismaModels.bookingMessage.create({
      data,
      include: {
        senderUser: { select: { fullName: true } },
      },
    });
  },
};
