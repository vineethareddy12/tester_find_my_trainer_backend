import { prisma } from '../../../config/database';

export const TrainerDashboardPrismaModels = {
  trainerProfile: prisma.trainerProfile,
  trainerSkill: prisma.trainerSkill,
  skillDemoVideo: prisma.skillDemoVideo,
  trainerModeSetting: prisma.trainerModeSetting,
  trainingOffering: prisma.trainingOffering,
  trainerAvailability: prisma.trainerAvailability,
  availabilitySlot: prisma.availabilitySlot,
} as const;
