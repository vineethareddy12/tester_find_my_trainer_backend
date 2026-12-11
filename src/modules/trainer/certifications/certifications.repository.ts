import { TrainerCertificationPrismaModels } from './certifications.model';

export const trainerCertificationsRepository = {
  listByTrainer(trainerProfileId: string) {
    return TrainerCertificationPrismaModels.trainerCertification.findMany({
      where: { trainerProfileId },
      orderBy: { createdAt: 'desc' },
    });
  },

  findOwned(id: string, trainerProfileId: string) {
    return TrainerCertificationPrismaModels.trainerCertification.findFirst({
      where: { id, trainerProfileId },
    });
  },

  create(data: {
    trainerProfileId: string;
    title: string;
    issuingBody: string;
    issueDate?: Date | null;
    expiryDate?: Date | null;
    credentialId?: string | null;
    certificateFileUrl?: string | null;
  }) {
    return TrainerCertificationPrismaModels.trainerCertification.create({ data });
  },

  update(
    id: string,
    data: {
      title?: string;
      issuingBody?: string;
      issueDate?: Date | null;
      expiryDate?: Date | null;
      credentialId?: string | null;
      certificateFileUrl?: string | null;
    },
  ) {
    return TrainerCertificationPrismaModels.trainerCertification.update({ where: { id }, data });
  },

  delete(id: string) {
    return TrainerCertificationPrismaModels.trainerCertification.delete({ where: { id } });
  },
};
