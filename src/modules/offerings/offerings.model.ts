import { prisma } from '../../config/database';

export const OfferingsPrismaModels = {
  trainerModeSetting: prisma.trainerModeSetting,
  trainingOffering: prisma.trainingOffering,
  batchGroup: prisma.batchGroup,
  trainerSkill: prisma.trainerSkill,
  skillCategory: prisma.skillCategory,
  platformSetting: prisma.platformSetting,
  adminAuditLog: prisma.adminAuditLog,
} as const;
