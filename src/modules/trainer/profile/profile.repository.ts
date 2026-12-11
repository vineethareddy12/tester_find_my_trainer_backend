import { prisma } from '../../../config/database';
import { TrainerProfilePrismaModels } from './profile.model';

export const trainerProfileRepository = {
  findFullByUserId(userId: string) {
    return TrainerProfilePrismaModels.trainerProfile.findUnique({
      where: { userId },
      include: {
        user: { select: { id: true, email: true, fullName: true, phone: true } },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
  },

  updateProfileAndUser(
    userId: string,
    trainerProfileId: string,
    userUpdate: { fullName?: string; phone?: string | null },
    profileUpdate: {
      headline?: string | null;
      bio?: string | null;
      primaryExpertise?: string | null;
      totalExperienceYears?: number;
      city?: string | null;
      state?: string | null;
      country?: string | null;
      languages?: string[];
    },
  ) {
    return prisma.$transaction(async (tx) => {
      if (userUpdate.fullName !== undefined || userUpdate.phone !== undefined) {
        await tx.user.update({ where: { id: userId }, data: userUpdate });
      }
      return tx.trainerProfile.update({
        where: { id: trainerProfileId },
        data: {
          ...profileUpdate,
          ...(profileUpdate.totalExperienceYears !== undefined ? { experienceProvided: true } : {}),
          // Reset profile verification to PENDING if edited after approval or rejection? Keep pending only when not yet approved.
        },
        include: {
          user: { select: { id: true, email: true, fullName: true, phone: true } },
          documents: { orderBy: { createdAt: 'desc' } },
        },
      });
    });
  },

  addDocument(data: {
    trainerProfileId: string;
    documentType: string;
    fileName: string;
    fileUrl: string;
    storageKey?: string;
  }) {
    return TrainerProfilePrismaModels.trainerDocument.create({ data });
  },

  findDocumentOwned(id: string, trainerProfileId: string) {
    return TrainerProfilePrismaModels.trainerDocument.findFirst({
      where: { id, trainerProfileId },
    });
  },

  deleteDocument(id: string) {
    return TrainerProfilePrismaModels.trainerDocument.delete({ where: { id } });
  },
};
