import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { prisma } from '../../../config/database';
import { downloadMediaTo, removeManagedObject, writeManagedObject } from '../../../integrations/media';
import { recalculateProfileCompletion } from '../trainer.shared';
import { buildDemoHls, demoAssetType, HLS_PLAYLIST, HLS_THUMBNAIL } from './hls';

import { VIDEO_MAX_ATTEMPTS } from './demo-videos.service';
// ffmpeg has a shorter deadline; this lease covers bounded processing plus file transfer.
const LEASE_MS = 60 * 60_000;

export async function processNextDemo() {
  const now = new Date();
  const stale = new Date(now.getTime() - LEASE_MS);
  await prisma.demoVideoVersion.updateMany({
    where: { media: { provider: 's3' }, status: 'PROCESSING', claimedAt: { lt: stale }, attempts: { gte: VIDEO_MAX_ATTEMPTS } },
    data: { status: 'FAILED', error: 'Processing time limit reached. Re-upload the demo.', claimedAt: null },
  });
  const available = {
    media: { provider: 's3' },
    attempts: { lt: VIDEO_MAX_ATTEMPTS },
    OR: [{ status: 'QUEUED' }, { status: 'PROCESSING', claimedAt: { lt: stale } }],
  };
  const job = await prisma.demoVideoVersion.findFirst({
    where: available,
    orderBy: { createdAt: 'asc' },
  });
  if (!job) return false;

  const claim = await prisma.demoVideoVersion.updateMany({
    where: { ...available, id: job.id, attempts: job.attempts },
    data: { status: 'PROCESSING', attempts: { increment: 1 }, error: null, claimedAt: now },
  });
  if (!claim.count) return true;
  const attempt = job.attempts + 1;
  let directory: string | undefined;
  let provider: 'local' | 's3' | undefined;
  const written: string[] = [];
  let committed = false;
  let phase: 'read-source' | 'convert-video' | 'save-preview' = 'read-source';
  try {
    const source = await prisma.managedMedia.findFirst({
      where: { id: job.mediaId, purpose: 'DEMO_VIDEO', status: 'READY' },
    });
    if (!source?.storageKey || (source.provider !== 'local' && source.provider !== 's3')) {
      throw new Error('Could not find verified demo source');
    }
    provider = source.provider;
    const dir = await mkdtemp(path.join(os.tmpdir(), 'fmt-hls-'));
    directory = dir;
    const input = path.join(dir, 'source');
    await downloadMediaTo(source, input);
    phase = 'convert-video';
    const output = await buildDemoHls(input, dir, source.mimeType);
    phase = 'save-preview';
    const prefix = `hls/${job.demoId}/${job.id}/${attempt}`;
    for (const filename of output.files) {
      const key = `${prefix}/${filename}`;
      await writeManagedObject(provider, key, path.join(dir, filename), demoAssetType(filename));
      written.push(key);
    }
    const changed = await prisma.demoVideoVersion.updateMany({
      where: { id: job.id, status: 'PROCESSING', attempts: attempt, claimedAt: now },
      data: {
        status: 'READY',
        durationSeconds: output.durationSeconds,
        manifestKey: `${prefix}/${HLS_PLAYLIST}`,
        thumbnailKey: output.files.includes(HLS_THUMBNAIL) ? `${prefix}/${HLS_THUMBNAIL}` : null,
        error: null,
        claimedAt: null,
      },
    });
    committed = changed.count === 1;
    if (committed) {
      const demo = await prisma.skillDemoVideo.findUnique({
        where: { id: job.demoId },
        select: { trainerSkill: { select: { trainerProfileId: true } } },
      });
      if (demo) await recalculateProfileCompletion(demo.trainerSkill.trainerProfileId);
    }
  } catch (err) {
    const code = err instanceof Error ? (err as NodeJS.ErrnoException).code : undefined;
    const missingTools = phase === 'convert-video' && code === 'ENOENT';
    const failure = missingTools
      ? 'Video processing is unavailable right now. Contact support, then retry.'
      : phase === 'read-source'
        ? 'We couldn’t read the uploaded video. Retry processing in a moment.'
        : phase === 'save-preview'
          ? 'We couldn’t save the preview. Retry processing in a moment.'
          : 'We couldn’t convert this video. Try again, or replace it with a playable MP4, MOV, or WebM file.';
    console.error('Demo video processing job failed', {
      versionId: job.id, phase,
      cause: missingTools ? 'ffmpeg-or-ffprobe-not-found' : phase,
    });
    await prisma.demoVideoVersion.updateMany({
      where: { id: job.id, status: 'PROCESSING', attempts: attempt, claimedAt: now },
      data: {
        status: 'FAILED',
        error: failure,
        claimedAt: null,
      },
    });
  } finally {
    if (!committed && provider) {
      for (const key of written) await removeManagedObject(provider, key).catch(() => undefined);
    }
    if (directory) await rm(directory, { recursive: true, force: true });
  }
  return true;
}
