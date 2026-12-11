import { prisma } from '../../../config/database';

export const TrainerExperiencePrismaModels = {
  trainerExperience: prisma.trainerExperience,
} as const;
