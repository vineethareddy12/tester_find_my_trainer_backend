import { prisma } from '../../../config/database';
import { SkillsPrismaModels } from './skills.model';

export const skillsRepository = {
  findCategories(onlyActive = false) {
    return SkillsPrismaModels.skillCategory.findMany({
      where: onlyActive ? { isActive: true } : undefined,
      include: { _count: { select: { skills: true } } },
      orderBy: { name: 'asc' },
    });
  },

  findCategoryById(id: string) {
    return SkillsPrismaModels.skillCategory.findUnique({ where: { id } });
  },

  findCategoryBySlug(slug: string) {
    return SkillsPrismaModels.skillCategory.findUnique({ where: { slug } });
  },

  countSkillsByCategory(categoryId: string) {
    return SkillsPrismaModels.skill.count({ where: { categoryId } });
  },

  createCategory(data: { name: string; slug: string; description?: string }, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      const cat = await tx.skillCategory.create({ data });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'SKILL_CATEGORY_CREATED',
          targetEntity: 'SkillCategory',
          targetId: cat.id,
          metadata: { name: cat.name },
        },
      });
      return cat;
    });
  },

  updateCategory(
    id: string,
    data: { name?: string; slug?: string; description?: string | null; isActive?: boolean },
    adminUserId: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const cat = await tx.skillCategory.update({ where: { id }, data });

      // Cascade category activation/deactivation to child skills
      if (data.isActive !== undefined) {
        await tx.skill.updateMany({
          where: { categoryId: id },
          data: { isActive: data.isActive },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'SKILL_CATEGORY_UPDATED',
          targetEntity: 'SkillCategory',
          targetId: id,
          metadata: data,
        },
      });
      return cat;
    });
  },

  deleteCategory(id: string, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.skillCategory.delete({ where: { id } });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'SKILL_CATEGORY_DELETED',
          targetEntity: 'SkillCategory',
          targetId: id,
        },
      });
    });
  },

  findSkills(onlyActive = false) {
    return SkillsPrismaModels.skill.findMany({
      where: onlyActive ? { isActive: true, category: { isActive: true } } : undefined,
      include: { category: { select: { name: true, isActive: true } } },
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
    });
  },

  findSkillById(id: string) {
    return SkillsPrismaModels.skill.findUnique({
      where: { id },
      include: { category: { select: { id: true, name: true, isActive: true } } },
    });
  },

  findSkillBySlug(slug: string) {
    return SkillsPrismaModels.skill.findUnique({ where: { slug } });
  },

  countTrainerSkillUsage(skillId: string) {
    return SkillsPrismaModels.trainerSkill.count({ where: { skillId } });
  },

  createSkill(data: { categoryId: string; name: string; slug: string }, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      const skill = await tx.skill.create({
        data,
        include: { category: { select: { name: true, isActive: true } } },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'SKILL_CREATED',
          targetEntity: 'Skill',
          targetId: skill.id,
          metadata: { name: skill.name },
        },
      });
      return skill;
    });
  },

  updateSkill(
    id: string,
    data: { categoryId?: string; name?: string; slug?: string; isActive?: boolean },
    adminUserId: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const skill = await tx.skill.update({
        where: { id },
        data,
        include: { category: { select: { name: true, isActive: true } } },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'SKILL_UPDATED',
          targetEntity: 'Skill',
          targetId: id,
          metadata: data,
        },
      });
      return skill;
    });
  },

  deleteSkill(id: string, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.skill.delete({ where: { id } });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'SKILL_DELETED',
          targetEntity: 'Skill',
          targetId: id,
        },
      });
    });
  },
};
