import { ProficiencyLevel } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError } from '../../../common/errors';
import {
  getTrainerProfileOrThrow,
  recalculateProfileCompletion,
  requireEditableTrainerAccount,
} from '../trainer.shared';
import { trainerSkillsRepository } from './skills.repository';

function mapSkill(row: Awaited<ReturnType<typeof trainerSkillsRepository.listByTrainer>>[number]) {
  return {
    id: row.id,
    skillId: row.skillId,
    skillName: row.skill.name,
    categoryName: row.skill.category.name,
    proficiencyLevel: row.proficiencyLevel,
    yearsExperience: Number(row.yearsExperience),
    description: row.description,
    demoStatus: row.demoVideos[0]?.reviewStatus ?? null,
    demoVideoId: row.demoVideos[0]?.id ?? null,
  };
}

export const trainerSkillsService = {
  async list(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    const rows = await trainerSkillsRepository.listByTrainer(profile.id);
    return rows.map(mapSkill);
  },

  async create(
    userId: string,
    payload: {
      skillId: string;
      proficiencyLevel: ProficiencyLevel;
      yearsExperience: number;
      description?: string | null;
    },
  ) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const catalogSkill = await trainerSkillsRepository.findSkillCatalogById(payload.skillId);
    if (!catalogSkill || !catalogSkill.isActive) {
      throw new BadRequestError('Selected skill is not active or does not exist');
    }

    const dup = await trainerSkillsRepository.findDuplicate(profile.id, payload.skillId);
    if (dup) throw new ConflictError('You have already added this skill');

    const created = await trainerSkillsRepository.create({
      trainerProfileId: profile.id,
      ...payload,
    });
    await recalculateProfileCompletion(profile.id);
    return mapSkill(created);
  },

  async update(
    userId: string,
    id: string,
    payload: {
      proficiencyLevel?: ProficiencyLevel;
      yearsExperience?: number;
      description?: string | null;
    },
  ) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const existing = await trainerSkillsRepository.findOwned(id, profile.id);
    if (!existing) throw new NotFoundError('Trainer skill not found');

    const updated = await trainerSkillsRepository.update(id, payload);
    return mapSkill(updated);
  },

  async remove(userId: string, id: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const existing = await trainerSkillsRepository.findOwned(id, profile.id);
    if (!existing) throw new NotFoundError('Trainer skill not found');

    await trainerSkillsRepository.delete(id);
    await recalculateProfileCompletion(profile.id);
    return { deleted: true };
  },
};
