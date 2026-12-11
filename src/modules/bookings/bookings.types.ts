import { BookingStatus, TrainingMode, TrainingType } from '@prisma/client';
import { AdminBookingQueueKey } from './bookings.constants';

export interface CreateBookingRequestInput {
  trainerId: string;
  trainerSkillId: string;
  trainingOfferingId?: string;
  availabilitySlotId?: string;
  trainingMode: TrainingMode;
  trainingType: TrainingType;
  learnersCount: number;
  preferredDate?: string;
  preferredStartTime?: string;
  preferredEndTime?: string;
  timeZone: string;
  learningGoals?: string;
  applicantNotes?: string;
}

export interface ApplicantBookingsFilter {
  applicantUserId: string;
  status?: BookingStatus | 'IN_PROGRESS';
  page: number;
  limit: number;
}

export interface AdminBookingsFilter {
  queue?: AdminBookingQueueKey;
  status?: BookingStatus;
  search?: string;
  trainerId?: string;
  page: number;
  limit: number;
}

export interface TrainerBookingsFilter {
  userId: string;
  tab?: 'NEW_ASSIGNED' | 'AWAITING_RESPONSE' | 'ACCEPTED' | 'REJECTED' | 'ALTERNATIVE_TIMING' | 'ALL';
  page: number;
  limit: number;
}

export interface TrainerSessionsFilter {
  userId: string;
  tab?: 'UPCOMING_CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'ALL';
  page: number;
  limit: number;
}
