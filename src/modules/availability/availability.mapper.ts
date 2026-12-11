import {
  AvailabilitySlot,
  Skill,
  SkillCategory,
  TrainerAvailability,
  TrainerBlockedDate,
  TrainerProfile,
  TrainerSkill,
  TrainingOffering,
  User,
} from '@prisma/client';
import { formatUtcDateOnly, getTimeZoneShortLabel } from '../../common/utils/timezone.utils';
import {
  AdminAvailabilityRuleDto,
  AdminAvailabilitySlotDto,
  AdminBlockedDateDto,
  AvailabilityRuleDto,
  AvailabilitySlotDto,
  BlockedDateDto,
} from './availability.dto';

const offeringSelectFields = {
  id: true,
  title: true,
  trainingType: true,
  price: true,
  currency: true,
  minBatchSize: true,
  maxBatchSize: true,
  courseDurationValue: true,
  courseDurationUnit: true,
  totalSessions: true,
  isActive: true,
} as const;

export type OfferingSummaryRow = Pick<
  TrainingOffering,
  | 'id'
  | 'title'
  | 'trainingType'
  | 'price'
  | 'currency'
  | 'minBatchSize'
  | 'maxBatchSize'
  | 'courseDurationValue'
  | 'courseDurationUnit'
  | 'totalSessions'
  | 'isActive'
>;

export type RuleWithRelations = TrainerAvailability & {
  trainerSkill: TrainerSkill & { skill: Skill & { category: SkillCategory } };
  trainingOffering: OfferingSummaryRow | null;
  _count?: { availabilitySlots: number };
};

export type AdminRuleWithRelations = RuleWithRelations & {
  trainerProfile: TrainerProfile & { user: Pick<User, 'fullName' | 'email'> };
};

export type SlotWithRelations = AvailabilitySlot & {
  trainerSkill: TrainerSkill & { skill: Skill };
  trainingOffering: OfferingSummaryRow | null;
};

export { offeringSelectFields };

export type AdminSlotWithRelations = SlotWithRelations & {
  trainerProfile: TrainerProfile & { user: Pick<User, 'fullName' | 'email'> };
};

export type AdminBlockedWithRelations = TrainerBlockedDate & {
  trainerProfile: TrainerProfile & { user: Pick<User, 'fullName' | 'email'> };
};

function mapOfferingSnapshot(offering: OfferingSummaryRow | null) {
  if (!offering) return null;
  return {
    id: offering.id,
    title: offering.title,
    trainingType: offering.trainingType,
    price: Number(offering.price),
    currency: offering.currency,
    minBatchSize: offering.minBatchSize,
    maxBatchSize: offering.maxBatchSize,
    courseDurationValue: offering.courseDurationValue,
    courseDurationUnit: offering.courseDurationUnit,
    totalSessions: offering.totalSessions,
    isActive: offering.isActive,
  };
}

export function toAvailabilityRuleDto(row: RuleWithRelations): AvailabilityRuleDto {
  return {
    id: row.id,
    trainerProfileId: row.trainerProfileId,
    trainerSkillId: row.trainerSkillId,
    skillName: row.trainerSkill.skill.name,
    categoryName: row.trainerSkill.skill.category.name,
    trainingOfferingId: row.trainingOfferingId,
    offeringTitle: row.trainingOffering?.title ?? null,
    offering: mapOfferingSnapshot(row.trainingOffering),
    trainingMode: row.trainingMode,
    daysOfWeek: row.daysOfWeek,
    startTime: row.startTime,
    endTime: row.endTime,
    timeZone: row.timeZone,
    timeZoneShort: getTimeZoneShortLabel(row.timeZone),
    sessionDurationMinutes: row.sessionDurationMinutes,
    capacity: row.capacity,
    effectiveStartDate: formatUtcDateOnly(row.effectiveStartDate),
    effectiveEndDate: formatUtcDateOnly(row.effectiveEndDate),
    isActive: row.isActive,
    notes: row.notes,
    upcomingSlotsCount: row._count?.availabilitySlots ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toAdminAvailabilityRuleDto(row: AdminRuleWithRelations): AdminAvailabilityRuleDto {
  return {
    ...toAvailabilityRuleDto(row),
    trainerName: row.trainerProfile.user.fullName,
    trainerEmail: row.trainerProfile.user.email,
  };
}

export function toBlockedDateDto(row: TrainerBlockedDate): BlockedDateDto {
  return {
    id: row.id,
    trainerProfileId: row.trainerProfileId,
    startDate: formatUtcDateOnly(row.startDate),
    endDate: formatUtcDateOnly(row.endDate),
    allDay: row.allDay,
    startTime: row.startTime,
    endTime: row.endTime,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAdminBlockedDateDto(row: AdminBlockedWithRelations): AdminBlockedDateDto {
  return {
    ...toBlockedDateDto(row),
    trainerName: row.trainerProfile.user.fullName,
    trainerEmail: row.trainerProfile.user.email,
  };
}

export function toAvailabilitySlotDto(row: SlotWithRelations): AvailabilitySlotDto {
  return {
    id: row.id,
    trainerProfileId: row.trainerProfileId,
    availabilityRuleId: row.availabilityRuleId,
    trainerSkillId: row.trainerSkillId,
    skillName: row.trainerSkill.skill.name,
    trainingOfferingId: row.trainingOfferingId,
    offeringTitle: row.trainingOffering?.title ?? null,
    offering: mapOfferingSnapshot(row.trainingOffering),
    trainingMode: row.trainingMode,
    slotDate: formatUtcDateOnly(row.slotDate),
    startTime: row.startTime,
    endTime: row.endTime,
    startUtc: row.startUtc.toISOString(),
    endUtc: row.endUtc.toISOString(),
    timeZone: row.timeZone,
    timeZoneShort: getTimeZoneShortLabel(row.timeZone, row.startUtc),
    totalCapacity: row.totalCapacity,
    bookedSeats: row.bookedSeats,
    remainingSeats: Math.max(0, row.totalCapacity - row.bookedSeats),
    status: row.status,
  };
}

export function toAdminAvailabilitySlotDto(row: AdminSlotWithRelations): AdminAvailabilitySlotDto {
  return {
    ...toAvailabilitySlotDto(row),
    trainerName: row.trainerProfile.user.fullName,
    trainerEmail: row.trainerProfile.user.email,
  };
}
