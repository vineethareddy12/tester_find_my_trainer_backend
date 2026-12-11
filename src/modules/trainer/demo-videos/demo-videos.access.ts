import { Router } from 'express';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { ApprovalStatus } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from '../../../common/errors';
import { sendSuccess } from '../../../common/responses';
import { prisma } from '../../../config/database';
import { env } from '../../../config/env';
import { managedObjectUrl, openManagedObject } from '../../../integrations/media';
import { localMediaPath } from '../../../integrations/media/storage';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authenticate } from '../../../middleware/authenticate';
import { PUBLISHED_TRAINER_BASE_WHERE } from '../../public/public.constants';
import { demoAssetType, HLS_PLAYLIST, HLS_THUMBNAIL, isDemoAsset, isDemoPlaylist } from './hls';

const DIRECT_MP4 = 'source.mp4';
const AUDIENCE = 'fmt-demo-hls';
const TTL = 10 * 60;
const uuid = z.string().uuid();
const claimsSchema = z.object({
  demoId: uuid,
  versionId: uuid,
  scope: z.enum(['public', 'preview']),
});

function idValue(value: unknown) {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new BadRequestError('Invalid demo video ID');
  return parsed.data;
}

function publicDemo(demoId: string) {
  return prisma.skillDemoVideo.findFirst({
    where: {
      id: demoId, reviewStatus: ApprovalStatus.APPROVED,
      trainerSkill: { trainerProfile: PUBLISHED_TRAINER_BASE_WHERE },
    },
  });
}

function legacyPlayback(url: string) {
  if (!url) throw new ConflictError('The demo is not ready to play');
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error();
  } catch {
    throw new ConflictError('The existing video URL cannot be played');
  }
  return { url, format: 'legacy' as const };
}

function playback(demoId: string, versionId: string, scope: 'public' | 'preview', withThumbnail: boolean, direct: boolean) {
  const token = jwt.sign({ demoId, versionId, scope }, env.JWT_ACCESS_SECRET, {
    audience: AUDIENCE, issuer: 'find-my-trainer-media', algorithm: 'HS256', expiresIn: TTL,
  });
  const base = `${env.BACKEND_URL.replace(/\/$/, '')}${env.API_PREFIX}/demos/assets/${token}`;
  return {
    url: `${base}/${direct ? DIRECT_MP4 : HLS_PLAYLIST}`,
    thumbnailUrl: withThumbnail ? `${base}/${HLS_THUMBNAIL}` : null,
    format: direct ? 'mp4' as const : 'hls' as const,
    expiresInSeconds: TTL,
  };
}

export const demoAccessRouter = Router();

demoAccessRouter.post('/public/demos/:id/playback-token', asyncHandler(async (req, res) => {
  const id = idValue(req.params.id);
  const demo = await publicDemo(id);
  if (!demo) throw new NotFoundError('Demo is not available for public playback');
  res.setHeader('Cache-Control', 'no-store');
  if (!demo.activeVersionId) return sendSuccess(res, legacyPlayback(demo.videoUrl), 'Playback available');
  const version = await prisma.demoVideoVersion.findFirst({
    where: { id: demo.activeVersionId, demoId: id, status: 'READY', reviewStatus: 'APPROVED' },
    include: { media: { select: { provider: true, storageKey: true } } },
  });
  if (!version || (!version.manifestKey && !(version.media.provider === 'local' && version.media.storageKey))) throw new ConflictError('The demo is not ready to play');
  return sendSuccess(res, playback(id, version.id, 'public', Boolean(version.thumbnailKey), !version.manifestKey), 'Playback authorized');
}));

demoAccessRouter.post('/demos/:id/preview-token', authenticate, asyncHandler(async (req, res) => {
  const id = idValue(req.params.id);
  const demo = await prisma.skillDemoVideo.findUnique({
    where: { id }, include: { trainerSkill: { include: { trainerProfile: { select: { userId: true } } } } },
  });
  const user = req.user!;
  const canReview = user.roles.includes('ADMIN') && user.permissions.includes('admin.trainers.approve');
  if (!demo || (!canReview && demo.trainerSkill.trainerProfile.userId !== user.id)) {
    throw new NotFoundError('Demo not found');
  }
  const requestedVersion = req.body?.versionId === undefined ? null : idValue(req.body.versionId);
  const versionId = requestedVersion ?? demo.pendingVersionId ?? demo.activeVersionId;
  res.setHeader('Cache-Control', 'no-store');
  if (!versionId) return sendSuccess(res, legacyPlayback(demo.videoUrl), 'Preview available');
  if (![demo.pendingVersionId, demo.activeVersionId].includes(versionId)) {
    throw new NotFoundError('Demo version not found');
  }
  const version = await prisma.demoVideoVersion.findFirst({
    where: { id: versionId, demoId: id, status: 'READY' },
    include: { media: { select: { provider: true, storageKey: true } } },
  });
  if (!version || (!version.manifestKey && !(version.media.provider === 'local' && version.media.storageKey))) throw new ConflictError('The demo is still processing');
  return sendSuccess(res, playback(id, version.id, 'preview', Boolean(version.thumbnailKey), !version.manifestKey), 'Preview authorized');
}));

demoAccessRouter.get('/demos/assets/:token/:file', asyncHandler(async (req, res) => {
  const file = String(req.params.file);
  if (file !== DIRECT_MP4 && !isDemoAsset(file)) throw new NotFoundError('Video file not found');
  const token = String(req.params.token);
  let claims: z.infer<typeof claimsSchema>;
  try {
    claims = claimsSchema.parse(jwt.verify(token, env.JWT_ACCESS_SECRET, {
      audience: AUDIENCE, issuer: 'find-my-trainer-media', algorithms: ['HS256'],
    }));
  } catch {
    throw new UnauthorizedError('Video access has expired or is invalid');
  }
  const demo = claims.scope === 'public'
    ? await publicDemo(claims.demoId)
    : await prisma.skillDemoVideo.findUnique({ where: { id: claims.demoId } });
  const allowed = demo && (demo.activeVersionId === claims.versionId || (claims.scope === 'preview' && demo.pendingVersionId === claims.versionId));
  if (!allowed) throw new NotFoundError('Video is no longer available');
  const version = await prisma.demoVideoVersion.findFirst({
    where: {
      id: claims.versionId, demoId: claims.demoId, status: 'READY',
      ...(claims.scope === 'public' ? { reviewStatus: 'APPROVED' } : {}),
    },
  });
  if (!version) throw new NotFoundError('Video file not found');
  const source = await prisma.managedMedia.findUnique({
    where: { id: version.mediaId },
    select: { provider: true, storageKey: true, status: true, mimeType: true },
  });
  if (source?.provider !== 'local' && source?.provider !== 's3') throw new NotFoundError('Video file not found');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (file === DIRECT_MP4) {
    if (version.manifestKey || source.provider !== 'local' || !source.storageKey ||
        source.status !== 'READY' || source.mimeType !== 'video/mp4') {
      throw new NotFoundError('Video file not found');
    }
    // Express streams the requested byte range without exposing a public file path.
    res.type('video/mp4');
    await new Promise<void>((resolve, reject) => {
      res.sendFile(localMediaPath(source.storageKey!), { acceptRanges: true, cacheControl: false }, (error) => {
        if (!error) return resolve();
        if ((error as NodeJS.ErrnoException).code === 'ENOENT' && !res.headersSent) return reject(new NotFoundError('Video file not found'));
        reject(error);
      });
    });
    return;
  }
  if (!version.manifestKey) throw new NotFoundError('Video file not found');
  const key = path.posix.join(path.posix.dirname(version.manifestKey), file);
  if (!isDemoPlaylist(file)) {
    // Relative segment names retain the scoped token, and bytes come directly from S3 in production.
    return res.redirect(302, await managedObjectUrl(source.provider, key, 'preview'));
  }
  // Keep master and rendition playlists at tokenized URLs so all relative child assets retain that token.
  const opened = await openManagedObject(source.provider, key);
  res.type(demoAssetType(file));
  await pipeline(opened, res);
}));
