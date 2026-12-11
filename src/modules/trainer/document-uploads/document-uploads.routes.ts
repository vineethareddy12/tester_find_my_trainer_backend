import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../../../common/errors';
import { sendSuccess } from '../../../common/responses';
import { authorizeMedia, finalizeMedia, transferMedia } from '../../../integrations/media';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authenticate } from '../../../middleware/authenticate';
import { authorizePermissions } from '../../../middleware/authorize';
import { getTrainerProfileOrThrow, requireEditableTrainerAccount } from '../trainer.shared';
import { documentPurposes } from './document-links';

export const trainerDocumentUploadRouter = Router();
const maxBytes = 10 * 1024 * 1024;
const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/png'];
const purposeSchema = z.enum(documentPurposes);
const uploadIdSchema = z.string().uuid();
trainerDocumentUploadRouter.use(authenticate, authorizePermissions('trainer.profile.update'));

trainerDocumentUploadRouter.post('/upload-authorize', asyncHandler(async (req, res) => {
  const profile = await getTrainerProfileOrThrow(req.user!.id);
  requireEditableTrainerAccount(profile.accountStatus);
  if (req.is('multipart/form-data')) {
    const upload = await transferMedia(req, res, { purposes: documentPurposes, maxBytes });
    return sendSuccess(res, { uploadId: upload.id }, 'Document file transferred');
  }
  const result = purposeSchema.safeParse(req.body?.purpose);
  if (!result.success) throw new BadRequestError('Choose a valid document purpose');
  const upload = await authorizeMedia(req, { purpose: result.data, maxBytes, allowedMimeTypes });
  return sendSuccess(res, upload, 'Document upload authorized', 201);
}));

trainerDocumentUploadRouter.post('/:uploadId/upload-complete', asyncHandler(async (req, res) => {
  const profile = await getTrainerProfileOrThrow(req.user!.id);
  requireEditableTrainerAccount(profile.accountStatus);
  const uploadId = uploadIdSchema.safeParse(req.params.uploadId);
  if (!uploadId.success) throw new BadRequestError('Invalid upload ID');
  const media = await finalizeMedia(req.user!.id, uploadId.data, documentPurposes);
  return sendSuccess(res, { uploadId: media.id, fileId: media.id, status: media.status }, 'Document upload complete');
}));
