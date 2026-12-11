import {
  TrainerModeSetting,
  TrainingOffering,
  TrainerProfile,
  TrainerSkill,
  Skill,
  SkillCategory,
  User,
} from '@prisma/client';
import { OFFERINGS_CONSTANTS } from './offerings.constants';
import {
  AdminTrainingOfferingDto,
  TrainerModeSettingDto,
  TrainingOfferingDto,
} from './offerings.dto';

type OfferingWithRelations = TrainingOffering & {
  trainerSkill: TrainerSkill & {
    skill: Skill & { category: SkillCategory };
  };
  _count?: {
    availabilityRules: number;
    batchGroups: number;
  };
};

type AdminOfferingWithRelations = OfferingWithRelations & {
  trainerProfile: TrainerProfile & {
    user: Pick<User, 'fullName' | 'email'>;
  };
};

export function toModeSettingDto(
  trainerProfileId: string,
  row: TrainerModeSetting | null,
  fallbackCity?: string | null,
): TrainerModeSettingDto {
  if (!row) {
    return {
      id: null,
      trainerProfileId,
      onlineEnabled: true,
      onlinePlatforms: [...OFFERINGS_CONSTANTS.DEFAULT_PLATFORMS],
      onlineTimingNotes: null,
      primaryTimeZone: OFFERINGS_CONSTANTS.DEFAULT_TIMEZONE,
      offlineEnabled: Boolean(fallbackCity),
      offlineCity: fallbackCity ?? null,
      offlineCities: fallbackCity ? [fallbackCity] : [],
      preferredLocations: [],
      travelAvailable: false,
      maxTravelDistanceKm: null,
      updatedAt: null,
    };
  }

  return {
    id: row.id,
    trainerProfileId: row.trainerProfileId,
    onlineEnabled: row.onlineEnabled,
    onlinePlatforms: row.onlinePlatforms,
    onlineTimingNotes: row.onlineTimingNotes,
    primaryTimeZone: row.primaryTimeZone,
    offlineEnabled: row.offlineEnabled,
    offlineCity: row.offlineCity,
    offlineCities:
      row.offlineCities.length > 0
        ? row.offlineCities
        : row.offlineCity
          ? [row.offlineCity]
          : [],
    preferredLocations: row.preferredLocations,
    travelAvailable: row.travelAvailable,
    maxTravelDistanceKm: row.maxTravelDistanceKm,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toOfferingDto(row: OfferingWithRelations): TrainingOfferingDto {
  return {
    id: row.id,
    trainerProfileId: row.trainerProfileId,
    trainerSkillId: row.trainerSkillId,
    skillName: row.trainerSkill.skill.name,
    categoryName: row.trainerSkill.skill.category.name,
    trainingMode: row.trainingMode,
    trainingType: row.trainingType,
    title: row.title,
    description: row.description,
    courseDurationValue: row.courseDurationValue,
    courseDurationUnit: row.courseDurationUnit,
    totalSessions: row.totalSessions,
    price: Number(row.price),
    adminDisplayPrice: row.adminDisplayPrice !== null ? Number(row.adminDisplayPrice) : null,
    currency: row.currency,
    minBatchSize: row.minBatchSize,
    maxBatchSize: row.maxBatchSize,
    isActive: row.isActive,
    complianceNotes: row.complianceNotes,
    availabilityRulesCount: row._count?.availabilityRules ?? 0,
    openBatchesCount: row._count?.batchGroups ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toAdminOfferingDto(row: AdminOfferingWithRelations): AdminTrainingOfferingDto {
  return {
    ...toOfferingDto(row),
    trainerName: row.trainerProfile.user.fullName,
    trainerEmail: row.trainerProfile.user.email,
    trainerAccountStatus: row.trainerProfile.accountStatus,
  };
}
