import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError } from '../../../common/errors';
import { sendSuccess } from '../../../common/responses';
import { prisma } from '../../../config/database';
import { privateMediaUrl } from '../../../integrations/media';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authenticate } from '../../../middleware/authenticate';
import { documentPurposes } from './document-links';

export const documentFilesRouter = Router();
documentFilesRouter.use(authenticate);

for (const mode of ['preview', 'download'] as const) {
  documentFilesRouter.post(`/:fileId/${mode}`, asyncHandler(async (req, res) => {
    const parsed = z.string().uuid().safeParse(req.params.fileId);
    if (!parsed.success) throw new NotFoundError('Document file not found');
    const media = await prisma.managedMedia.findUnique({ where: { id: parsed.data } });
    if (!media || !media.targetId || media.status !== 'READY' || !media.storageKey ||
        !documentPurposes.some((purpose) => purpose === media.purpose)) {
      throw new NotFoundError('Document file not found');
    }
    const user = req.user!;
    const adminMayReview = user.roles.includes('ADMIN') && user.permissions.includes('admin.trainers.view');
    const trainerOwnsFile = user.roles.includes('TRAINER') &&
      user.permissions.includes('trainer.profile.view') && user.id === media.ownerId;
    if (!adminMayReview && !trainerOwnsFile) throw new NotFoundError('Document file not found');

    // Never authorize an upload that was only finalized but has not been attached.
    const attachment = media.purpose === 'CERTIFICATE'
      ? await prisma.trainerCertification.findFirst({
          where: { id: media.targetId, fileId: media.id, trainerProfile: { userId: media.ownerId } },
          select: { id: true },
        })
      : await prisma.trainerDocument.findFirst({
          where: { id: media.targetId, fileId: media.id, documentType: media.purpose, trainerProfile: { userId: media.ownerId } },
          select: { id: true },
        });
    if (!attachment) throw new NotFoundError('Document file not found');

    const url = await privateMediaUrl(media, mode);
    res.setHeader('Cache-Control', 'private, no-store');
    return sendSuccess(res, { url }, `Document ${mode} authorized`);
  }));
}
