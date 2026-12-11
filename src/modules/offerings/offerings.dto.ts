import { TrainingMode, TrainingType } from '@prisma/client';

export interface TrainerModeSettingDto {
  id: string | null;
  trainerProfileId: string;
  onlineEnabled: boolean;
  onlinePlatforms: string[];
  onlineTimingNotes: string | null;
  primaryTimeZone: string;
  offlineEnabled: boolean;
  offlineCity: string | null;
  offlineCities: string[];
  preferredLocations: string[];
  travelAvailable: boolean;
  maxTravelDistanceKm: number | null;
  updatedAt: string | null;
}

export interface TrainingOfferingDto {
  id: string;
  trainerProfileId: string;
  trainerSkillId: string;
  skillName: string;
  categoryName: string;
  trainingMode: TrainingMode;
  trainingType: TrainingType;
  title: string;
  description: string | null;
  courseDurationValue: number;
  courseDurationUnit: string;
  totalSessions: number;
  price: number;
  adminDisplayPrice: number | null;
  currency: string;
  minBatchSize: number;
  maxBatchSize: number;
  isActive: boolean;
  complianceNotes: string | null;
  availabilityRulesCount: number;
  openBatchesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTrainingOfferingDto extends TrainingOfferingDto {
  trainerName: string;
  trainerEmail: string;
  trainerAccountStatus: string;
}
