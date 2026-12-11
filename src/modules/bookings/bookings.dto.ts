import type { ScheduleProposal } from './bookings.coordination';
import {
  BookingAssignmentStatus,
  BookingMessageChannel,
  BookingStatus,
  RoleCode,
  TrainingMode,
  TrainingType,
} from '@prisma/client';

export interface BookingSummaryDto {
  id: string;
  bookingNumber: string;
  status: BookingStatus;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  requestedTrainerId: string;
  requestedTrainerName: string;
  assignedTrainerId: string | null;
  assignedTrainerName: string | null;
  skillName: string;
  offeringTitle: string | null;
  trainingMode: TrainingMode;
  trainingType: TrainingType;
  learnersCount: number;
  preferredDate: string | null;
  preferredStartTime: string | null;
  preferredEndTime: string | null;
  confirmedDate: string | null;
  confirmedStartTime: string | null;
  confirmedEndTime: string | null;
  coordinationMode: boolean;
  timeZone: string;
  meetingLinkOrVenue: string | null;
  requiresReplacementApproval: boolean;
  replacementApprovedByApplicant: boolean | null;
  adminQuotedFee: number | null;
  adminQuotedCurrency: string | null;
  trainerPayoutFee: number | null;
  trainerPayoutCurrency: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookingAssignmentDto {
  id: string;
  trainerProfileId: string;
  trainerName: string;
  isAlternative: boolean;
  status: BookingAssignmentStatus;
  notes: string | null;
  assignedAt: string;
  respondedAt: string | null;
}

export interface BookingResponseDto {
  id: string;
  trainerProfileId: string;
  trainerName: string;
  decision: string;
  reason: string | null;
  suggestedDatesJson: unknown;
  remarksForAdmin: string | null;
  createdAt: string;
}

export interface BookingStatusHistoryDto {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: RoleCode;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  reason: string | null;
  metadata: unknown;
  createdAt: string;
}

export interface BookingDetailDto extends BookingSummaryDto {
  confirmedSessionEndsAt: string | null;
  guestBooking: boolean;
  scheduleProposal: ScheduleProposal | null;
  learningGoals: string | null;
  applicantNotes: string | null;
  adminNotes: string | null;
  cancellationReason: string | null;
  rescheduleRequestedDate: string | null;
  rescheduleRequestedStart: string | null;
  rescheduleRequestedEnd: string | null;
  rescheduleReason: string | null;
  availabilitySlotId: string | null;
  trainingOfferingId: string | null;
  offeringPrice: number | null;
  offeringCurrency: string | null;
  confirmation: {
    id: string;
    confirmedDate: string;
    confirmedStartTime: string;
    confirmedEndTime: string;
    timeZone: string;
    meetingLinkOrVenue: string | null;
    finalFee: number;
    currency: string;
    confirmedAt: string;
  } | null;
  assignments: BookingAssignmentDto[];
  responses: BookingResponseDto[];
  statusHistory: BookingStatusHistoryDto[];
}

export interface BookingMessageDto {
  id: string;
  bookingId: string;
  senderRole: RoleCode;
  senderLabel: string;
  channel: BookingMessageChannel;
  body: string;
  relayedFromId: string | null;
  createdAt: string;
}

export interface AdminBookingMessagesDto {
  applicantChannel: BookingMessageDto[];
  trainerChannel: BookingMessageDto[];
}
