import { prisma } from '../../../config/database';

export const AdminDashboardPrismaModels = {
  user: prisma.user,
  trainerProfile: prisma.trainerProfile,
  applicantProfile: prisma.applicantProfile,
  skillDemoVideo: prisma.skillDemoVideo,
  adminAuditLog: prisma.adminAuditLog,
  trainingOffering: prisma.trainingOffering,
  trainerAvailability: prisma.trainerAvailability,
  availabilitySlot: prisma.availabilitySlot,
} as const;
