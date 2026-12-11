import { Prisma } from '@prisma/client';
import { formatUtcDateOnly } from '../../common/utils/timezone.utils';
import { EligibleReviewBookingDto, TrainerReviewDto } from './reviews.dto';

export type ReviewWithRelations = Prisma.TrainerReviewGetPayload<{
  include: {
    trainerProfile: { include: { user: { select: { fullName: true } } } };
    applicantUser: { select: { fullName: true } };
    booking: { select: { bookingNumber: true } };
  };
}>;

export type EligibleBookingRecord = Prisma.BookingGetPayload<{
  include: {
    requestedTrainer: { include: { user: { select: { fullName: true } } } };
    assignedTrainer: { include: { user: { select: { fullName: true } } } };
    trainerSkill: { include: { skill: { select: { name: true } } } };
    confirmation: true;
  };
}>;

export const toTrainerReviewDto = (record: ReviewWithRelations): TrainerReviewDto => ({
  id: record.id,
  bookingId: record.bookingId,
  bookingNumber: record.booking?.bookingNumber ?? null,
  trainerProfileId: record.trainerProfileId,
  trainerName: record.trainerProfile.user.fullName,
  applicantUserId: record.applicantUserId,
  applicantName: record.applicantUser.fullName,
  rating: record.rating,
  title: record.title,
  comment: record.comment,
  status: record.status,
  isApproved: record.isApproved,
  isReported: record.isReported,
  reportReason: record.reportReason,
  moderationNotes: record.moderationNotes,
  moderatedAt: record.moderatedAt ? record.moderatedAt.toISOString() : null,
  createdAt: record.createdAt.toISOString(),
});

export const toEligibleReviewBookingDto = (
  booking: EligibleBookingRecord,
): EligibleReviewBookingDto => ({
  bookingId: booking.id,
  bookingNumber: booking.bookingNumber,
  trainerProfileId: booking.assignedTrainerId ?? booking.requestedTrainerId,
  trainerName:
    booking.assignedTrainer?.user.fullName ?? booking.requestedTrainer.user.fullName,
  skillName: booking.trainerSkill.skill.name,
  completedDate: formatUtcDateOnly(booking.confirmedDate ?? booking.preferredDate ?? booking.updatedAt),
  trainingMode: booking.trainingMode,
});
