import { prisma } from '../../../config/database';

export const TrainerSkillsPrismaModels = {
  trainerSkill: prisma.trainerSkill,
  skill: prisma.skill,
} as const;
