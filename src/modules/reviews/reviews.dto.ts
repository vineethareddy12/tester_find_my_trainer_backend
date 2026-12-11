import { ReviewModerationStatus } from '@prisma/client';

export interface EligibleReviewBookingDto {
  bookingId: string;
  bookingNumber: string;
  trainerProfileId: string;
  trainerName: string;
  skillName: string;
  completedDate: string;
  trainingMode: string;
}

export interface TrainerReviewDto {
  id: string;
  bookingId: string | null;
  bookingNumber: string | null;
  trainerProfileId: string;
  trainerName: string;
  applicantUserId: string;
  applicantName: string;
  rating: number;
  title: string | null;
  comment: string | null;
  status: ReviewModerationStatus;
  isApproved: boolean;
  isReported: boolean;
  reportReason: string | null;
  moderationNotes: string | null;
  moderatedAt: string | null;
  createdAt: string;
}
