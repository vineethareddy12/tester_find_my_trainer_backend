import { BookingStatus, NotificationType, ReviewModerationStatus } from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors';
import { confirmedSessionEnd } from '../bookings/bookings.mapper';
import { prisma } from '../../config/database';
import { notificationsService } from '../notifications';
import { toEligibleReviewBookingDto, toTrainerReviewDto } from './reviews.mapper';
import { reviewsRepository } from './reviews.repository';
import { CreateReviewInput, ListAdminReviewsFilter, ModerateReviewInput } from './reviews.types';

function sessionHasEnded(booking: Parameters<typeof confirmedSessionEnd>[0]) {
  const end = confirmedSessionEnd(booking);
  return end !== null && end.getTime() <= Date.now();
}

export const reviewsService = {
  async listEligibleBookings(applicantUserId: string) {
    const bookings = await reviewsRepository.findEligibleBookings(applicantUserId);
    return bookings.filter(sessionHasEnded).map(toEligibleReviewBookingDto);
  },

  async listMyReviews(applicantUserId: string) {
    const reviews = await reviewsRepository.findApplicantReviews(applicantUserId);
    return reviews.map(toTrainerReviewDto);
  },

  async submitReview(applicantUserId: string, input: CreateReviewInput) {
    const booking = await reviewsRepository.findBookingForReview(input.bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    if (booking.applicantUserId !== applicantUserId) {
      throw new ForbiddenError('You can only review your own completed bookings');
    }
    if (booking.status !== BookingStatus.COMPLETED) {
      throw new BadRequestError('Only COMPLETED bookings are eligible for trainer reviews');
    }
    if (!sessionHasEnded(booking)) {
      throw new BadRequestError('You can leave a review only after the confirmed session has ended');
    }
    if (booking.review) {
      throw new ConflictError('A review has already been submitted for this booking');
    }

    const trainerProfileId = booking.assignedTrainerId ?? booking.requestedTrainerId;
    const created = await prisma.trainerReview.create({
      data: {
        trainerProfileId,
        applicantUserId,
        bookingId: booking.id,
        rating: input.rating,
        title: input.title,
        comment: input.comment,
        status: ReviewModerationStatus.PENDING,
        isApproved: false,
      },
      include: reviewsRepository.REVIEW_INCLUDE,
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.GENERAL,
      title: `New Trainer Review Pending Moderation (${booking.bookingNumber})`,
      message: `${created.applicantUser.fullName} submitted a ${input.rating}-star review for ${created.trainerProfile.user.fullName}.`,
      link: '/admin/reviews',
    });

    return toTrainerReviewDto(created);
  },

  async reportReview(reviewId: string, reason: string) {
    const existing = await reviewsRepository.findById(reviewId);
    if (!existing) throw new NotFoundError('Review not found');

    const updated = await prisma.trainerReview.update({
      where: { id: reviewId },
      data: {
        isReported: true,
        reportReason: reason,
      },
      include: reviewsRepository.REVIEW_INCLUDE,
    });

    await notificationsService.notifyAdmins({
      type: NotificationType.GENERAL,
      title: `Trainer Review Flagged`,
      message: `A review for ${updated.trainerProfile.user.fullName} was reported for moderation: "${reason}".`,
      link: '/admin/reviews',
    });

    return toTrainerReviewDto(updated);
  },

  async adminListReviews(filter: ListAdminReviewsFilter) {
    const { items, total } = await reviewsRepository.findAdminReviews(filter);
    return {
      items: items.map(toTrainerReviewDto),
      total,
    };
  },

  async adminModerateReview(
    reviewId: string,
    adminUserId: string,
    input: ModerateReviewInput,
  ) {
    const existing = await reviewsRepository.findById(reviewId);
    if (!existing) throw new NotFoundError('Review not found');

    let nextStatus = existing.status;
    let nextIsApproved = existing.isApproved;
    let nextReported = existing.isReported;

    switch (input.action) {
      case 'APPROVE':
        nextStatus = ReviewModerationStatus.APPROVED;
        nextIsApproved = true;
        nextReported = false;
        break;
      case 'REJECT':
        nextStatus = ReviewModerationStatus.REJECTED;
        nextIsApproved = false;
        nextReported = false;
        break;
      case 'HIDE':
        nextStatus = ReviewModerationStatus.HIDDEN;
        nextIsApproved = false;
        nextReported = false;
        break;
      case 'DISMISS_REPORT':
        nextReported = false;
        break;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const moderated = await tx.trainerReview.update({
        where: { id: reviewId },
        data: {
          status: nextStatus,
          isApproved: nextIsApproved,
          isReported: nextReported,
          moderationNotes: input.moderationNotes ?? existing.moderationNotes,
          moderatedByUserId: adminUserId,
          moderatedAt: new Date(),
        },
        include: reviewsRepository.REVIEW_INCLUDE,
      });

      const stats = await tx.trainerReview.aggregate({
        where: {
          trainerProfileId: existing.trainerProfileId,
          isApproved: true,
        },
        _avg: { rating: true },
        _count: { id: true },
      });

      await tx.trainerProfile.update({
        where: { id: existing.trainerProfileId },
        data: {
          averageRating: stats._avg.rating ? Number(stats._avg.rating.toFixed(2)) : null,
          reviewCount: stats._count.id,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: `REVIEW_${input.action}`,
          targetEntity: 'TrainerReview',
          targetId: reviewId,
          metadata: {
            trainerProfileId: existing.trainerProfileId,
            nextStatus,
            averageRating: stats._avg.rating,
            reviewCount: stats._count.id,
          },
        },
      });

      return moderated;
    });

    await notificationsService.notifyUser({
      userId: existing.applicantUserId,
      type: NotificationType.GENERAL,
      title: `Review Moderation Update`,
      message: `Your review for ${existing.trainerProfile.user.fullName} has been marked ${nextStatus}.`,
      link: '/applicant/reviews',
      sendEmail: false,
    });

    return toTrainerReviewDto(updated);
  },
};
