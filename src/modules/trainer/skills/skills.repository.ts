import { ProficiencyLevel } from '@prisma/client';
import { TrainerSkillsPrismaModels } from './skills.model';

export const trainerSkillsRepository = {
  listByTrainer(trainerProfileId: string) {
    return TrainerSkillsPrismaModels.trainerSkill.findMany({
      where: { trainerProfileId },
      include: {
        skill: { include: { category: { select: { name: true } } } },
        demoVideos: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  findSkillCatalogById(skillId: string) {
    return TrainerSkillsPrismaModels.skill.findUnique({ where: { id: skillId } });
  },

  findDuplicate(trainerProfileId: string, skillId: string) {
    return TrainerSkillsPrismaModels.trainerSkill.findUnique({
      where: { trainerProfileId_skillId: { trainerProfileId, skillId } },
    });
  },

  findOwned(id: string, trainerProfileId: string) {
    return TrainerSkillsPrismaModels.trainerSkill.findFirst({
      where: { id, trainerProfileId },
    });
  },

  create(data: {
    trainerProfileId: string;
    skillId: string;
    proficiencyLevel: ProficiencyLevel;
    yearsExperience: number;
    description?: string | null;
  }) {
    return TrainerSkillsPrismaModels.trainerSkill.create({
      data,
      include: {
        skill: { include: { category: { select: { name: true } } } },
        demoVideos: true,
      },
    });
  },

  update(
    id: string,
    data: {
      proficiencyLevel?: ProficiencyLevel;
      yearsExperience?: number;
      description?: string | null;
    },
  ) {
    return TrainerSkillsPrismaModels.trainerSkill.update({
      where: { id },
      data,
      include: {
        skill: { include: { category: { select: { name: true } } } },
        demoVideos: true,
      },
    });
  },

  delete(id: string) {
    return TrainerSkillsPrismaModels.trainerSkill.delete({ where: { id } });
  },
};
