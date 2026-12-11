import { ApprovalStatus } from '@prisma/client';
import { SkillDemoVideoPrismaModels } from './demo-videos.model';

export const trainerDemosRepository = {
  listByTrainer(trainerProfileId: string) {
    return SkillDemoVideoPrismaModels.skillDemoVideo.findMany({
      where: { trainerSkill: { trainerProfileId } },
      include: {
        trainerSkill: {
          include: {
            skill: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  findOwnedTrainerSkill(trainerSkillId: string, trainerProfileId: string) {
    return SkillDemoVideoPrismaModels.trainerSkill.findFirst({
      where: { id: trainerSkillId, trainerProfileId },
    });
  },

  findOwnedDemo(id: string, trainerProfileId: string) {
    return SkillDemoVideoPrismaModels.skillDemoVideo.findFirst({
      where: { id, trainerSkill: { trainerProfileId } },
      include: { trainerSkill: { include: { skill: { select: { id: true, name: true } } } } },
    });
  },

  create(data: {
    trainerSkillId: string;
    title: string;
    description?: string | null;
    videoUrl: string;
    storageKey?: string | null;
    durationSeconds?: number | null;
  }) {
    return SkillDemoVideoPrismaModels.skillDemoVideo.create({
      data: {
        ...data,
        reviewStatus: ApprovalStatus.PENDING,
      },
      include: { trainerSkill: { include: { skill: { select: { id: true, name: true } } } } },
    });
  },

  update(
    id: string,
    data: {
      title?: string;
      description?: string | null;
      videoUrl?: string;
      storageKey?: string | null;
      durationSeconds?: number | null;
      reviewStatus?: ApprovalStatus;
      reviewNotes?: string | null;
      reviewedAt?: Date | null;
    },
  ) {
    return SkillDemoVideoPrismaModels.skillDemoVideo.update({
      where: { id },
      data,
      include: { trainerSkill: { include: { skill: { select: { id: true, name: true } } } } },
    });
  },

  delete(id: string) {
    return SkillDemoVideoPrismaModels.skillDemoVideo.delete({ where: { id } });
  },
};
