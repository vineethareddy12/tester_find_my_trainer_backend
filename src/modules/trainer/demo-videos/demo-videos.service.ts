import { NotificationType } from '@prisma/client';
import { prisma } from '../../../config/database';
import { notificationsService } from '../../notifications/notifications.service';
import { AppError, BadRequestError, ConflictError, NotFoundError } from '../../../common/errors';
import { loadOwnedMedia } from '../../../integrations/media';
import {
  getTrainerProfileOrThrow,
  recalculateProfileCompletion,
  requireApprovedTrainerAccount,
} from '../trainer.shared';
import { trainerDemosRepository } from './demo-videos.repository';
import { commitDemoSource } from './demo-videos.source';
import { LOCAL_MP4_ERROR, validateLocalDemoMp4 } from './demo-videos.local-mp4';

export const VIDEO_PURPOSE = 'DEMO_VIDEO' as const;
export const VIDEO_LIMIT = 100 * 1024 * 1024;
export const VIDEO_MAX_ATTEMPTS = 3;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

export async function ownedDemo(userId: string, demoId: string, write = true) {
  const profile = await getTrainerProfileOrThrow(userId);
  if (write) requireApprovedTrainerAccount(profile.accountStatus);
  const demo = await trainerDemosRepository.findOwnedDemo(demoId, profile.id);
  if (!demo) throw new NotFoundError('Demo video not found');
  return { demo, profile };
}

function mapDemo(row: Awaited<ReturnType<typeof trainerDemosRepository.listByTrainer>>[number], version?: { status: string; reviewStatus: string } | null) {
  return {
    id: row.id,
    trainerSkillId: row.trainerSkillId,
    skillName: row.trainerSkill.skill.name,
    title: row.title,
    description: row.description,
    videoUrl: row.videoUrl,
    mediaManaged: Boolean(row.activeVersionId || row.pendingVersionId || !row.videoUrl),
    activeVersionId: row.activeVersionId,
    pendingVersionId: row.pendingVersionId,
    processingStatus: version?.status ?? (row.videoUrl ? 'READY' : 'DRAFT'),
    pendingReviewStatus: row.pendingVersionId ? version?.reviewStatus ?? null : null,
    durationSeconds: row.durationSeconds,
    reviewStatus: row.reviewStatus,
    reviewNotes: row.reviewNotes,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function processingState(demo: { activeVersionId: string | null; pendingVersionId: string | null; videoUrl: string }) {
  const versionId = demo.pendingVersionId ?? demo.activeVersionId;
  const version = versionId ? await prisma.demoVideoVersion.findUnique({ where: { id: versionId }, include: { media: { select: { provider: true, mimeType: true } } } }) : null;
  const status = version?.status ?? (demo.videoUrl ? 'READY' : 'DRAFT');
  const startedAt = status === 'QUEUED' ? version?.updatedAt
    : status === 'PROCESSING' ? version?.claimedAt ?? version?.updatedAt
    : undefined;
  const slowAfterMs = status === 'QUEUED' ? 45_000 : 120_000;
  const attempts = version?.attempts ?? 0;
  const local = version?.media.provider === 'local';
  const prepareLocalPreview = Boolean(local && demo.pendingVersionId
    && version?.media.mimeType === 'video/mp4' && ['QUEUED', 'PROCESSING', 'FAILED'].includes(status)
    && version.error !== LOCAL_MP4_ERROR);
  return {
    status,
    stage: status === 'PROCESSING' ? 'TRANSCODING' : status,
    progress: status === 'READY' ? 100 : null,
    isTakingLong: Boolean(startedAt && Date.now() - startedAt.getTime() >= slowAfterMs),
    attempts,
    canRetry: local ? prepareLocalPreview : status === 'FAILED' && Boolean(demo.pendingVersionId) && attempts < VIDEO_MAX_ATTEMPTS,
    prepareLocalPreview,
    error: version?.error ?? null,
    versionId,
    pendingReviewStatus: demo.pendingVersionId ? version?.reviewStatus ?? null : null,
  };
}

export const trainerDemosService = {
  async list(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    const rows = await trainerDemosRepository.listByTrainer(profile.id);
    const ids = rows.flatMap((row) => row.pendingVersionId ?? row.activeVersionId ?? []);
    const versions = await prisma.demoVideoVersion.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, reviewStatus: true } });
    const lookup = new Map(versions.map((version) => [version.id, version]));
    return rows.map((row) => mapDemo(row, lookup.get(row.pendingVersionId ?? row.activeVersionId ?? '')));
  },

  async create(userId: string, payload: { trainerSkillId: string; title: string; description?: string | null }) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);
    if (!await trainerDemosRepository.findOwnedTrainerSkill(payload.trainerSkillId, profile.id)) {
      throw new BadRequestError('Selected skill does not belong to your trainer profile');
    }
    const created = await trainerDemosRepository.create({ ...payload, videoUrl: '' });
    // A draft does not count as an uploaded or approved demo.
    return mapDemo(created);
  },

  async updateOrReplace(userId: string, id: string, payload: { title?: string; description?: string | null }) {
    await ownedDemo(userId, id);
    return mapDemo(await trainerDemosRepository.update(id, payload));
  },

  async checkCanAuthorize(userId: string, id: string) {
    const { demo } = await ownedDemo(userId, id);
    if (demo.pendingVersionId) {
      const pending = await prisma.demoVideoVersion.findUnique({ where: { id: demo.pendingVersionId } });
      if (pending && (pending.status === 'QUEUED' || pending.status === 'PROCESSING' || (pending.status === 'READY' && pending.reviewStatus === 'PENDING'))) {
        throw new ConflictError('A replacement is already processing or awaiting review');
      }
    }
  },

  async complete(userId: string, id: string, uploadId: string) {
    const { profile } = await ownedDemo(userId, id);
    const upload = await loadOwnedMedia(userId, uploadId, [VIDEO_PURPOSE]);
    if (upload.targetId !== id) throw new NotFoundError('Upload does not belong to this demo');
    const known = await prisma.demoVideoVersion.findUnique({ where: { mediaId: uploadId } });
    if (!known) {
      await this.checkCanAuthorize(userId, id);
      const stored = await commitDemoSource(upload);
      const direct = stored.provider === 'local';
      const durationSeconds = direct ? await validateLocalDemoMp4(stored) : null;
      await prisma.$transaction(async (tx) => {
        // Serializes competing completion requests for this logical demo.
        await tx.$queryRaw`SELECT 1 FROM skill_demo_videos WHERE id = CAST(${id} AS uuid) FOR UPDATE`;
        const row = await tx.skillDemoVideo.findUnique({ where: { id } });
        if (!row) throw new NotFoundError('Demo video not found');
        if (await tx.demoVideoVersion.findUnique({ where: { mediaId: uploadId } })) return;
        if (await tx.demoVideoVersion.findFirst({ where: { demoId: id, media: { sequence: { gt: upload.sequence } } }, select: { id: true } })) {
          throw new ConflictError('A newer file has already been submitted for this demo');
        }
        if (row.pendingVersionId) {
          const pending = await tx.demoVideoVersion.findUnique({ where: { id: row.pendingVersionId } });
          if (pending && (['QUEUED', 'PROCESSING'].includes(pending.status) || (pending.status === 'READY' && pending.reviewStatus === 'PENDING'))) {
            throw new ConflictError('A replacement is already processing or awaiting review');
          }
        }
        const version = await tx.demoVideoVersion.create({ data: { demoId: id, mediaId: uploadId, status: direct ? 'READY' : 'QUEUED', durationSeconds } });
        await tx.skillDemoVideo.update({ where: { id }, data: { pendingVersionId: version.id } });
      });
      await recalculateProfileCompletion(profile.id);
      await notificationsService.notifyAdmins({
        type: NotificationType.GENERAL,
        title: 'New Skill Demo Uploaded',
        message: 'A trainer uploaded a new skill demo video for review.',
        link: `/admin/trainers/${profile.id}`,
        sendEmail: false,
      });
    }
    return this.processing(userId, id);
  },

  async processing(userId: string, id: string) {
    const { demo } = await ownedDemo(userId, id, false);
    return processingState(demo);
  },

  async retry(userId: string, id: string) {
    const { demo } = await ownedDemo(userId, id);
    if (!demo.pendingVersionId) throw new ConflictError('Upload a video before requesting processing');
    const version = await prisma.demoVideoVersion.findFirst({ where: { id: demo.pendingVersionId, demoId: id }, include: { media: true } });
    if (!version) throw new NotFoundError('Video version not found');
    if (version.media.provider === 'local' && ['FAILED', 'QUEUED', 'PROCESSING'].includes(version.status)) {
      const where = {
        id: version.id, status: version.status, attempts: version.attempts,
        demo: { pendingVersionId: version.id },
      };
      try {
        const durationSeconds = await validateLocalDemoMp4(version.media);
        const updated = await prisma.demoVideoVersion.updateMany({
          where, data: { status: 'READY', durationSeconds, error: null, claimedAt: null },
        });
        if (updated.count) await recalculateProfileCompletion((await ownedDemo(userId, id, false)).profile.id);
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== 'DEMO_LOCAL_MP4_REQUIRED') throw error;
        await prisma.demoVideoVersion.updateMany({ where, data: { status: 'FAILED', error: LOCAL_MP4_ERROR, claimedAt: null } });
        throw error;
      }
      return this.processing(userId, id);
    }
    if (['READY', 'QUEUED', 'PROCESSING'].includes(version.status)) return processingState(demo);
    if (version.status !== 'FAILED' || version.attempts >= VIDEO_MAX_ATTEMPTS) throw new ConflictError('Retry limit reached. Upload another video.');
    await prisma.demoVideoVersion.updateMany({
      where: { id: version.id, status: 'FAILED', attempts: version.attempts },
      data: { status: 'QUEUED', error: null, claimedAt: null },
    });
    return processingState(demo);
  },

  async remove(userId: string, id: string) {
    const { profile } = await ownedDemo(userId, id);
    await trainerDemosRepository.delete(id);
    // Private bytes are cleaned by retention policy; deleting a record immediately revokes playback.
    await recalculateProfileCompletion(profile.id);
    return { deleted: true };
  },
};
