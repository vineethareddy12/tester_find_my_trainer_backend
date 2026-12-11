import { prisma } from '../../config/database';

export const AvailabilityPrismaModels = {
  trainerAvailability: prisma.trainerAvailability,
  trainerBlockedDate: prisma.trainerBlockedDate,
  availabilitySlot: prisma.availabilitySlot,
  trainerSkill: prisma.trainerSkill,
  trainingOffering: prisma.trainingOffering,
  adminAuditLog: prisma.adminAuditLog,
} as const;
