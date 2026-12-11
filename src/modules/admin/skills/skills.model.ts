import { prisma } from '../../../config/database';

export const SkillsPrismaModels = {
  skillCategory: prisma.skillCategory,
  skill: prisma.skill,
  trainerSkill: prisma.trainerSkill,
  adminAuditLog: prisma.adminAuditLog,
} as const;
