import { DayOfWeek, SlotStatus, TrainingMode, TrainingType } from '@prisma/client';

export interface OfferingSummarySnapshot {
  id: string;
  title: string;
  trainingType: TrainingType;
  price: number;
  currency: string;
  minBatchSize: number;
  maxBatchSize: number;
  courseDurationValue: number;
  courseDurationUnit: string;
  totalSessions: number;
  isActive: boolean;
}

export interface AvailabilityRuleDto {
  id: string;
  trainerProfileId: string;
  trainerSkillId: string;
  skillName: string;
  categoryName: string;
  trainingOfferingId: string | null;
  offeringTitle: string | null;
  offering: OfferingSummarySnapshot | null;
  trainingMode: TrainingMode;
  daysOfWeek: DayOfWeek[];
  startTime: string;
  endTime: string;
  timeZone: string;
  timeZoneShort: string;
  sessionDurationMinutes: number;
  capacity: number;
  effectiveStartDate: string;
  effectiveEndDate: string;
  isActive: boolean;
  notes: string | null;
  upcomingSlotsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAvailabilityRuleDto extends AvailabilityRuleDto {
  trainerName: string;
  trainerEmail: string;
}

export interface BlockedDateDto {
  id: string;
  trainerProfileId: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
  reason: string | null;
  createdAt: string;
}

export interface AdminBlockedDateDto extends BlockedDateDto {
  trainerName: string;
  trainerEmail: string;
}

export interface AvailabilitySlotDto {
  id: string;
  trainerProfileId: string;
  availabilityRuleId: string;
  trainerSkillId: string;
  skillName: string;
  trainingOfferingId: string | null;
  offeringTitle: string | null;
  offering: OfferingSummarySnapshot | null;
  trainingMode: TrainingMode;
  slotDate: string;
  startTime: string;
  endTime: string;
  startUtc: string;
  endUtc: string;
  timeZone: string;
  timeZoneShort: string;
  totalCapacity: number;
  bookedSeats: number;
  remainingSeats: number;
  status: SlotStatus;
}

export interface AdminAvailabilitySlotDto extends AvailabilitySlotDto {
  trainerName: string;
  trainerEmail: string;
}

export interface AdminScheduleConflictDto {
  trainerProfileId: string;
  trainerName: string;
  trainerEmail: string;
  ruleA: AdminAvailabilityRuleDto;
  ruleB: AdminAvailabilityRuleDto;
  sampleConflictDate: string;
}
