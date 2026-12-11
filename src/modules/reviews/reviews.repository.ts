import { BookingStatus, Prisma, ReviewModerationStatus } from '@prisma/client';
import { ReviewsPrismaModels } from './reviews.model';
import { EligibleBookingRecord, ReviewWithRelations } from './reviews.mapper';
import { ListAdminReviewsFilter } from './reviews.types';

const REVIEW_INCLUDE = {
  trainerProfile: { include: { user: { select: { fullName: true } } } },
  applicantUser: { select: { fullName: true } },
  booking: { select: { bookingNumber: true } },
} satisfies Prisma.TrainerReviewInclude;

export const reviewsRepository = {
  REVIEW_INCLUDE,

  async findBookingForReview(bookingId: string) {
    return ReviewsPrismaModels.booking.findUnique({
      where: { id: bookingId },
      include: {
        review: { select: { id: true } },
        confirmation: true,
        assignedTrainer: { include: { user: { select: { fullName: true } } } },
        requestedTrainer: { include: { user: { select: { fullName: true } } } },
      },
    });
  },

  async findEligibleBookings(applicantUserId: string): Promise<EligibleBookingRecord[]> {
    return ReviewsPrismaModels.booking.findMany({
      where: {
        applicantUserId,
        status: BookingStatus.COMPLETED,
        OR: [{ confirmedEndUtc: { lte: new Date() } }, { confirmedEndUtc: null }],
        review: { is: null },
      },
      include: {
        requestedTrainer: { include: { user: { select: { fullName: true } } } },
        assignedTrainer: { include: { user: { select: { fullName: true } } } },
        trainerSkill: { include: { skill: { select: { name: true } } } },
        confirmation: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
  },

  async findApplicantReviews(applicantUserId: string): Promise<ReviewWithRelations[]> {
    return ReviewsPrismaModels.trainerReview.findMany({
      where: { applicantUserId },
      include: REVIEW_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  },

  async findById(id: string): Promise<ReviewWithRelations | null> {
    return ReviewsPrismaModels.trainerReview.findUnique({
      where: { id },
      include: REVIEW_INCLUDE,
    });
  },

  async findAdminReviews(filter: ListAdminReviewsFilter): Promise<{
    items: ReviewWithRelations[];
    total: number;
  }> {
    let where: Prisma.TrainerReviewWhereInput = {};
    switch (filter.tab) {
      case 'PENDING':
        where = { status: ReviewModerationStatus.PENDING };
        break;
      case 'REPORTED':
        where = { isReported: true };
        break;
      case 'APPROVED':
        where = { status: ReviewModerationStatus.APPROVED };
        break;
      case 'HIDDEN':
        where = {
          status: { in: [ReviewModerationStatus.HIDDEN, ReviewModerationStatus.REJECTED] },
        };
        break;
      default:
        where = {};
    }

    const [items, total] = await Promise.all([
      ReviewsPrismaModels.trainerReview.findMany({
        where,
        include: REVIEW_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      ReviewsPrismaModels.trainerReview.count({ where }),
    ]);

    return { items, total };
  },
};
