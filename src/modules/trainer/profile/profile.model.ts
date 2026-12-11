import { prisma } from '../../../config/database';

export const TrainerProfilePrismaModels = {
  trainerProfile: prisma.trainerProfile,
  trainerDocument: prisma.trainerDocument,
  user: prisma.user,
} as const;
