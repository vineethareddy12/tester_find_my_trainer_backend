import { DayOfWeek, SlotStatus, TrainingMode } from '@prisma/client';

export interface AvailabilityRuleCandidate {
  id?: string;
  trainerSkillId: string;
  skillName?: string;
  trainingMode: TrainingMode;
  daysOfWeek: DayOfWeek[];
  startTime: string;
  endTime: string;
  timeZone: string;
  effectiveStartDate: string; // YYYY-MM-DD
  effectiveEndDate: string; // YYYY-MM-DD
}

export interface ConflictDetail {
  conflictingRuleId: string;
  conflictingSkillName: string;
  conflictingTrainingMode: TrainingMode;
  conflictingDays: DayOfWeek[];
  conflictingStartTime: string;
  conflictingEndTime: string;
  conflictingTimeZone: string;
  sampleConflictDate: string;
}

export interface CreateAvailabilityRuleInput {
  trainerSkillId: string;
  trainingOfferingId?: string | null;
  trainingMode: TrainingMode;
  daysOfWeek: DayOfWeek[];
  startTime: string;
  endTime: string;
  timeZone: string;
  sessionDurationMinutes: number;
  capacity?: number;
  effectiveStartDate: string;
  effectiveEndDate: string;
  notes?: string | null;
}

export interface ScheduleWindowInput {
  daysOfWeek: DayOfWeek[];
  startTime: string;
  endTime: string;
}

export interface CreateAvailabilityBatchInput {
  trainerSkillId: string;
  trainingOfferingId?: string | null;
  trainingMode: TrainingMode;
  timeZone: string;
  sessionDurationMinutes: number;
  capacity?: number;
  effectiveStartDate: string;
  effectiveEndDate: string;
  notes?: string | null;
  schedules: ScheduleWindowInput[];
}

export interface UpdateAvailabilityRuleInput {
  trainingOfferingId?: string | null;
  trainingMode?: TrainingMode;
  daysOfWeek?: DayOfWeek[];
  startTime?: string;
  endTime?: string;
  timeZone?: string;
  sessionDurationMinutes?: number;
  capacity?: number;
  effectiveStartDate?: string;
  effectiveEndDate?: string;
  isActive?: boolean;
  notes?: string | null;
}

export interface CreateBlockedDateInput {
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime?: string | null;
  endTime?: string | null;
  reason?: string | null;
}

export interface SlotsFilter {
  trainerProfileId?: string;
  trainerSkillId?: string;
  skillId?: string;
  trainingMode?: TrainingMode;
  fromDate?: string;
  toDate?: string;
  fromTime?: string;
  toTime?: string;
  status?: SlotStatus;
  search?: string;
  page: number;
  limit: number;
}

export interface AdminAvailabilityFilter {
  trainerProfileId?: string;
  skillId?: string;
  trainingMode?: TrainingMode;
  fromDate?: string;
  toDate?: string;
  fromTime?: string;
  toTime?: string;
  isActive?: boolean;
  search?: string;
  page: number;
  limit: number;
}

export interface AdminBlockedDatesFilter {
  trainerProfileId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

export interface AdminConflictsFilter {
  trainerProfileId?: string;
  skillId?: string;
  trainingMode?: TrainingMode;
  fromDate?: string;
  toDate?: string;
  fromTime?: string;
  toTime?: string;
  search?: string;
}
