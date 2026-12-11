import { NotFoundError } from '../../../common/errors';
import {
  getTrainerProfileOrThrow,
  recalculateProfileCompletion,
  requireEditableTrainerAccount,
} from '../trainer.shared';
import { trainerExperienceRepository } from './experience.repository';

export const trainerExperienceService = {
  async list(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    return trainerExperienceRepository.listByTrainer(profile.id);
  },

  async create(
    userId: string,
    payload: {
      organization: string;
      roleTitle: string;
      startDate: string;
      endDate?: string | null;
      isCurrent: boolean;
      description?: string | null;
    },
  ) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const created = await trainerExperienceRepository.create({
      trainerProfileId: profile.id,
      organization: payload.organization,
      roleTitle: payload.roleTitle,
      startDate: new Date(payload.startDate),
      endDate: payload.isCurrent || !payload.endDate ? null : new Date(payload.endDate),
      isCurrent: payload.isCurrent,
      description: payload.description,
    });
    await recalculateProfileCompletion(profile.id);
    return created;
  },

  async update(
    userId: string,
    id: string,
    payload: {
      organization?: string;
      roleTitle?: string;
      startDate?: string;
      endDate?: string | null;
      isCurrent?: boolean;
      description?: string | null;
    },
  ) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const existing = await trainerExperienceRepository.findOwned(id, profile.id);
    if (!existing) throw new NotFoundError('Experience record not found');

    return trainerExperienceRepository.update(id, {
      ...payload,
      startDate: payload.startDate ? new Date(payload.startDate) : undefined,
      endDate:
        payload.isCurrent === true
          ? null
          : payload.endDate !== undefined
            ? payload.endDate
              ? new Date(payload.endDate)
              : null
            : undefined,
    });
  },

  async remove(userId: string, id: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const existing = await trainerExperienceRepository.findOwned(id, profile.id);
    if (!existing) throw new NotFoundError('Experience record not found');

    await trainerExperienceRepository.delete(id);
    await recalculateProfileCompletion(profile.id);
    return { deleted: true };
  },
};
