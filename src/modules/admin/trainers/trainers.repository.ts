import { ApprovalStatus, Prisma, TrainerAccountStatus } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../../common/errors';
import { prisma } from '../../../config/database';
import { AdminTrainersPrismaModels } from './trainers.model';

export const adminTrainersRepository = {
  async findMany(filter: {
    page: number;
    limit: number;
    search?: string;
    accountStatus?: TrainerAccountStatus;
    profileApprovalStatus?: ApprovalStatus;
    isPublished?: boolean;
  }) {
    const where: Prisma.TrainerProfileWhereInput = {
      ...(filter.accountStatus ? { accountStatus: filter.accountStatus } : {}),
      ...(filter.profileApprovalStatus ? { profileApprovalStatus: filter.profileApprovalStatus } : {}),
      ...(filter.isPublished !== undefined ? { isPublished: filter.isPublished } : {}),
      ...(filter.search
        ? {
            OR: [
              { primaryExpertise: { contains: filter.search, mode: 'insensitive' } },
              { city: { contains: filter.search, mode: 'insensitive' } },
              { user: { fullName: { contains: filter.search, mode: 'insensitive' } } },
              { user: { email: { contains: filter.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      AdminTrainersPrismaModels.trainerProfile.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, status: true } },
          _count: {
            select: { skills: true, experiences: true, certifications: true, documents: true },
          },
          skills: {
            include: {
              demoVideos: {
                where: { OR: [{ videoUrl: { not: '' } }, { pendingVersionId: { not: null } }, { activeVersionId: { not: null } }] },
                select: { reviewStatus: true },
              },
            },
          },
          modeSetting: { select: { id: true } },
          offerings: { where: { isActive: true }, select: { id: true } },
          availabilityRules: { where: { isActive: true }, select: { id: true } },
        },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        orderBy: { createdAt: 'desc' },
      }),
      AdminTrainersPrismaModels.trainerProfile.count({ where }),
    ]);

    return { items, total };
  },

  findDetailById(id: string) {
    return AdminTrainersPrismaModels.trainerProfile.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, status: true, createdAt: true, passwordHash: true, verificationExpiresAt: true, emailVerifiedAt: true } },
        experiences: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
        certifications: { orderBy: { createdAt: 'desc' } },
        documents: { orderBy: { createdAt: 'desc' } },
        skills: {
          include: {
            skill: { include: { category: { select: { name: true } } } },
            demoVideos: { orderBy: { createdAt: 'desc' }, include: { versions: { select: { id: true, status: true, reviewStatus: true } } } },
          },
          orderBy: { createdAt: 'desc' },
        },
        modeSetting: true,
        offerings: {
          include: { trainerSkill: { include: { skill: { select: { name: true } } } } },
          orderBy: { createdAt: 'desc' },
        },
        availabilityRules: {
          include: {
            trainerSkill: { include: { skill: { select: { name: true } } } },
            trainingOffering: { select: { title: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  },

  findByIdBasic(id: string) {
    return AdminTrainersPrismaModels.trainerProfile.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, fullName: true, phone: true, status: true, emailVerifiedAt: true } },
        skills: { include: { demoVideos: { select: { id: true, reviewStatus: true } } } },
        modeSetting: { select: { id: true } },
        offerings: { where: { isActive: true }, select: { id: true } },
        availabilityRules: { where: { isActive: true }, select: { id: true } },
      },
    });
  },

  getSetting(key: string) {
    return AdminTrainersPrismaModels.platformSetting.findUnique({ where: { key } });
  },

  updateAccountDecision(
    id: string,
    decision: TrainerAccountStatus,
    notes: string | undefined,
    adminUserId: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainerProfile.update({
        where: { id },
        data: {
          accountStatus: decision,
          accountReviewNotes: notes ?? null,
          ...(decision !== TrainerAccountStatus.APPROVED ? { isPublished: false } : {}),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: `TRAINER_ACCOUNT_${decision}`,
          targetEntity: 'TrainerProfile',
          targetId: id,
          metadata: { decision, notes },
        },
      });
      return updated;
    });
  },

  updateProfileDecision(
    id: string,
    decision: ApprovalStatus,
    notes: string | undefined,
    adminUserId: string,
    fields: string[],
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainerProfile.update({
        where: { id },
        data: {
          profileApprovalStatus: decision,
          profileReviewNotes: notes ?? null,
          profileReviewFields: fields,
          ...(decision !== ApprovalStatus.APPROVED ? { isPublished: false, isReadyForPublish: false } : {}),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: `TRAINER_PROFILE_${decision}`,
          targetEntity: 'TrainerProfile',
          targetId: id,
          metadata: { decision, notes, fields },
        },
      });
      return updated;
    });
  },

  scheduleInterview(
    id: string,
    interviewerName: string,
    interviewScheduledAt: Date,
    interviewNotes: string | undefined,
    adminUserId: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainerProfile.update({
        where: { id },
        data: {
          interviewStatus: 'SCHEDULED',
          interviewerName,
          interviewScheduledAt,
          interviewNotes: interviewNotes ?? null,
          interviewResult: null,
          interviewCompletedAt: null,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'TRAINER_INTERVIEW_SCHEDULED',
          targetEntity: 'TrainerProfile',
          targetId: id,
          metadata: { interviewerName, interviewScheduledAt: interviewScheduledAt.toISOString() },
        },
      });
      return updated;
    });
  },

  completeInterview(
    id: string,
    result: 'PASSED' | 'FAILED' | 'ON_HOLD',
    interviewNotes: string | undefined,
    adminUserId: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainerProfile.update({
        where: { id },
        data: {
          interviewStatus: 'COMPLETED',
          interviewCompletedAt: new Date(),
          interviewResult: result,
          interviewNotes: interviewNotes ?? null,
          ...(result === 'PASSED'
            ? { accountStatus: TrainerAccountStatus.APPROVED }
            : result === 'FAILED'
              ? { accountStatus: TrainerAccountStatus.REJECTED, isPublished: false }
              : {}),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: `TRAINER_INTERVIEW_${result}`,
          targetEntity: 'TrainerProfile',
          targetId: id,
          metadata: { result, interviewNotes },
        },
      });
      return updated;
    });
  },

  markReadyForPublish(id: string, notes: string | undefined, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainerProfile.update({
        where: { id },
        data: {
          isReadyForPublish: true,
          profileReviewNotes: notes ?? null,
          profileCompletionPct: 100,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'TRAINER_MARKED_READY',
          targetEntity: 'TrainerProfile',
          targetId: id,
          metadata: { notes },
        },
      });
      return updated;
    });
  },

  deleteTrainerPermanently(userId: string, trainerProfileId: string, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.user.delete({ where: { id: userId } });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'TRAINER_DELETED_PERMANENTLY',
          targetEntity: 'TrainerProfile',
          targetId: trainerProfileId,
          metadata: { deletedUserId: userId },
        },
      });
      return { deleted: true };
    });
  },

  updatePublishStatus(id: string, isPublished: boolean, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainerProfile.update({
        where: { id },
        data: {
          isPublished,
          publishedAt: isPublished ? new Date() : null,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: isPublished ? 'TRAINER_PUBLISHED' : 'TRAINER_UNPUBLISHED',
          targetEntity: 'TrainerProfile',
          targetId: id,
          metadata: { isPublished },
        },
      });
      return updated;
    });
  },

  updateSuspendStatus(id: string, suspend: boolean, notes: string | undefined, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainerProfile.update({
        where: { id },
        data: {
          accountStatus: suspend ? TrainerAccountStatus.SUSPENDED : TrainerAccountStatus.APPROVED,
          ...(suspend ? { isPublished: false } : {}),
          ...(notes ? { accountReviewNotes: notes } : {}),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: suspend ? 'TRAINER_SUSPENDED' : 'TRAINER_REACTIVATED',
          targetEntity: 'TrainerProfile',
          targetId: id,
          metadata: { suspend, notes },
        },
      });
      return updated;
    });
  },

  findDemoById(demoId: string) {
    return AdminTrainersPrismaModels.skillDemoVideo.findUnique({
      where: { id: demoId },
      include: {
        trainerSkill: {
          include: {
            skill: { select: { name: true } },
            trainerProfile: {
              include: { user: { select: { email: true, fullName: true } } },
            },
          },
        },
      },
    });
  },

  reviewDemo(demoId: string, decision: ApprovalStatus, notes: string | undefined, adminUserId: string, versionId?: string) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM skill_demo_videos WHERE id = CAST(${demoId} AS uuid) FOR UPDATE`;
      const demo = await tx.skillDemoVideo.findUnique({ where: { id: demoId } });
      if (!demo) throw new NotFoundError('Demo video not found');
      let next: Prisma.SkillDemoVideoUncheckedUpdateInput = {
        reviewStatus: decision,
        reviewNotes: notes ?? null,
        reviewedAt: new Date(),
      };

      if (demo.pendingVersionId) {
        if (!versionId || versionId !== demo.pendingVersionId) {
          throw new ConflictError('The demo changed. Refresh and preview the current version before reviewing it.');
        }
        const pending = await tx.demoVideoVersion.findFirst({
          where: { id: versionId, demoId, status: 'READY', reviewStatus: 'PENDING' },
        });
        if (!pending) throw new ConflictError('Only a processed demo awaiting review can be approved or rejected');
        if (decision === ApprovalStatus.APPROVED) {
          next = {
            ...next, activeVersionId: pending.id, pendingVersionId: null,
            durationSeconds: pending.durationSeconds, videoUrl: '', storageKey: null,
          };
        } else if (demo.activeVersionId || (demo.videoUrl && demo.reviewStatus === ApprovalStatus.APPROVED)) {
          // Keep the approved version public when a replacement fails review.
          next = { reviewNotes: notes ?? null, reviewedAt: new Date() };
        }
        await tx.demoVideoVersion.update({ where: { id: pending.id }, data: { reviewStatus: decision } });
      } else if (!demo.videoUrl && !demo.activeVersionId) {
        throw new ConflictError('Upload and process the demo before reviewing it');
      } else if (versionId && versionId !== demo.activeVersionId) {
        throw new ConflictError('The demo changed. Refresh before reviewing it.');
      }

      const updated = await tx.skillDemoVideo.update({ where: { id: demoId }, data: next });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: `DEMO_VIDEO_${decision}`,
          targetEntity: 'SkillDemoVideo',
          targetId: demoId,
          metadata: { decision, notes, ...(versionId ? { versionId } : {}) },
        },
      });
      return updated;
    });
  },


  async listInterviews(filters: {
    page: number;
    limit: number;
    status?: string;
    result?: string;
    date?: string;
    search?: string;
  }) {
    const where: Record<string, unknown> = {};

    if (filters.status && filters.status !== 'ALL') {
      where.interviewStatus = filters.status;
    }
    if (filters.result && filters.result !== 'ALL') {
      where.interviewResult = filters.result;
    }
    if (filters.date) {
      const start = new Date(`${filters.date}T00:00:00.000Z`);
      const end = new Date(`${filters.date}T23:59:59.999Z`);
      where.interviewScheduledAt = { gte: start, lte: end };
    }
    if (filters.search) {
      where.OR = [
        { interviewerName: { contains: filters.search, mode: 'insensitive' } },
        { user: { fullName: { contains: filters.search, mode: 'insensitive' } } },
        { user: { email: { contains: filters.search, mode: 'insensitive' } } },
      ];
    }

    const skip = (filters.page - 1) * filters.limit;

    const [total, rows] = await Promise.all([
      prisma.trainerProfile.count({ where }),
      prisma.trainerProfile.findMany({
        where,
        skip,
        take: filters.limit,
        orderBy: [
          { interviewScheduledAt: { sort: 'desc', nulls: 'last' } },
          { updatedAt: 'desc' },
        ],
        select: {
          id: true,
          primaryExpertise: true,
          interviewStatus: true,
          interviewerName: true,
          interviewScheduledAt: true,
          interviewCompletedAt: true,
          interviewResult: true,
          interviewNotes: true,
          user: {
            select: {
              fullName: true,
              email: true,
            },
          },
        },
      }),
    ]);

    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        fullName: r.user.fullName,
        email: r.user.email,
        primaryExpertise: r.primaryExpertise,
        interviewStatus: r.interviewStatus,
        interviewerName: r.interviewerName,
        interviewScheduledAt: r.interviewScheduledAt,
        interviewCompletedAt: r.interviewCompletedAt,
        interviewResult: r.interviewResult,
        interviewNotes: r.interviewNotes,
      })),
    };
  },
};
