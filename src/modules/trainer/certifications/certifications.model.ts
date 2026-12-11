import { prisma } from '../../../config/database';

export const TrainerCertificationPrismaModels = {
  trainerCertification: prisma.trainerCertification,
} as const;
