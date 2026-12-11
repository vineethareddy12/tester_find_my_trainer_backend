import { TrainerExperiencePrismaModels } from './experience.model';

export const trainerExperienceRepository = {
  listByTrainer(trainerProfileId: string) {
    return TrainerExperiencePrismaModels.trainerExperience.findMany({
      where: { trainerProfileId },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });
  },

  findOwned(id: string, trainerProfileId: string) {
    return TrainerExperiencePrismaModels.trainerExperience.findFirst({
      where: { id, trainerProfileId },
    });
  },

  create(data: {
    trainerProfileId: string;
    organization: string;
    roleTitle: string;
    startDate: Date;
    endDate?: Date | null;
    isCurrent: boolean;
    description?: string | null;
  }) {
    return TrainerExperiencePrismaModels.trainerExperience.create({ data });
  },

  update(
    id: string,
    data: {
      organization?: string;
      roleTitle?: string;
      startDate?: Date;
      endDate?: Date | null;
      isCurrent?: boolean;
      description?: string | null;
    },
  ) {
    return TrainerExperiencePrismaModels.trainerExperience.update({ where: { id }, data });
  },

  delete(id: string) {
    return TrainerExperiencePrismaModels.trainerExperience.delete({ where: { id } });
  },
};
