import { prisma } from '../../../config/database';

export const AdminTrainersPrismaModels = {
  trainerProfile: prisma.trainerProfile,
  skillDemoVideo: prisma.skillDemoVideo,
  platformSetting: prisma.platformSetting,
  adminAuditLog: prisma.adminAuditLog,
} as const;
