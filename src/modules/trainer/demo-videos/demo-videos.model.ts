import { prisma } from '../../../config/database';

export const SkillDemoVideoPrismaModels = {
  skillDemoVideo: prisma.skillDemoVideo,
  trainerSkill: prisma.trainerSkill,
} as const;
