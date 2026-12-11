import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../../../common/errors';
import { sendSuccess } from '../../../common/responses';
import { prisma } from '../../../config/database';
import {
  authorizeMedia,
  finalizeMedia,
  loadOwnedMedia,
  publicMediaUrl,
  transferMedia,
} from '../../../integrations/media';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import {
  getTrainerProfileOrThrow,
  recalculateProfileCompletion,
  requireEditableTrainerAccount,
} from '../trainer.shared';

const PHOTO = {
  purpose: 'PHOTO' as const,
  maxBytes: 5 * 1024 * 1024,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
};
const PURPOSES = ['PHOTO'] as const;

function readUploadId(value: unknown): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw new BadRequestError('A valid photo upload ID is required');
  return parsed.data;
}

export const trainerPhotoRouter = Router();

trainerPhotoRouter.post(
  '/upload-authorize',
  authorizePermissions('trainer.profile.update'),
  asyncHandler(async (req, res) => {
    const profile = await getTrainerProfileOrThrow(req.user!.id);
    requireEditableTrainerAccount(profile.accountStatus);

    if (req.is('multipart/form-data')) {
      const row = await transferMedia(req, res, { purposes: [...PURPOSES], maxBytes: PHOTO.maxBytes });
      return sendSuccess(res, { uploadId: row.id, status: row.status }, 'Photo bytes received');
    }

    if (!req.is('application/json')) {
      throw new BadRequestError('Use JSON to authorize an upload, or multipart form data to transfer a local photo');
    }

    const upload = await authorizeMedia(req, PHOTO);
    return sendSuccess(res, upload, 'Photo upload authorized', 201);
  }),
);

trainerPhotoRouter.post(
  '/uploads/:uploadId/upload-complete',
  authorizePermissions('trainer.profile.update'),
  asyncHandler(async (req, res) => {
    const id = readUploadId(req.params.uploadId);
    const userId = req.user!.id;
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);
    const media = await finalizeMedia(userId, id, [...PURPOSES]);

    if (media.status !== 'READY') {
      return sendSuccess(res, { uploadId: id, status: media.status }, 'Photo is being validated', 202);
    }

    // The file is already verified and stored. Hold a per-profile row lock only
    // during the pointer swap; overlapping completions cannot regress a photo.
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM trainer_profiles WHERE id = ${profile.id}::uuid FOR UPDATE`;
      const current = await tx.trainerProfile.findUnique({
        where: { id: profile.id },
        select: {
          accountStatus: true,
          photoUploadId: true,
          photoUrl: true,
          photoUpload: { select: { sequence: true } },
        },
      });
      if (!current) throw new NotFoundError('Trainer profile not found');
      requireEditableTrainerAccount(current.accountStatus);

      if (current.photoUploadId === media.id) {
        return { photoUrl: current.photoUrl, active: true };
      }
      if (current.photoUpload && media.sequence < current.photoUpload.sequence) {
        return { photoUrl: current.photoUrl, active: false };
      }

      const photoUrl = publicMediaUrl(media);
      await tx.trainerProfile.update({
        where: { id: profile.id },
        // Keep existing public response mappers and onboarding checks compatible.
        // This is a stable display URL, not a signed URL or the staged object.
        data: { photoUploadId: media.id, photoUrl },
      });
      return { photoUrl, active: true };
    });

    // Retrying a successful completion also recovers if scoring failed earlier.
    if (result.active) await recalculateProfileCompletion(profile.id);

    return sendSuccess(res, {
      uploadId: id,
      status: 'READY',
      active: result.active,
      photoUrl: result.photoUrl,
    }, result.active ? 'Trainer profile photo updated' : 'A newer trainer photo is already active');
  }),
);

trainerPhotoRouter.get(
  '/uploads/:uploadId',
  authorizePermissions('trainer.profile.view'),
  asyncHandler(async (req, res) => {
    const id = readUploadId(req.params.uploadId);
    const profile = await getTrainerProfileOrThrow(req.user!.id);
    const media = await loadOwnedMedia(req.user!.id, id, [...PURPOSES]);
    const active = profile.photoUploadId === media.id;
    return sendSuccess(res, {
      uploadId: id,
      status: media.status,
      active,
      ...(active && media.status === 'READY' ? { photoUrl: profile.photoUrl } : {}),
    });
  }),
);
