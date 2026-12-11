import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../../../common/errors';
import { sendSuccess } from '../../../common/responses';
import { env } from '../../../config/env';
import { authorizeMedia, transferMedia } from '../../../integrations/media';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { trainerDemosController } from './demo-videos.controller';
import { trainerDemosService, VIDEO_LIMIT, VIDEO_PURPOSE, VIDEO_TYPES } from './demo-videos.service';
import { createDemoVideoSchema, demoCompleteSchema, demoIdSchema, updateDemoVideoSchema } from './demo-videos.validation';

export const trainerDemosRouter = Router();
const manage = authorizePermissions('trainer.demos.manage');

trainerDemosRouter.get('/demos', manage, asyncHandler(trainerDemosController.list));
trainerDemosRouter.post('/demos', manage, validateRequest(createDemoVideoSchema), asyncHandler(trainerDemosController.create));
trainerDemosRouter.post('/demos/upload-authorize', manage, asyncHandler(async (req, res) => {
  if (req.is('multipart/form-data')) {
    await transferMedia(req, res, { purposes: [VIDEO_PURPOSE], maxBytes: VIDEO_LIMIT });
    return sendSuccess(res, { uploaded: true }, 'Demo file received');
  }
  const decoded = z.object({ demoId: z.string().uuid() }).safeParse(req.body);
  if (!decoded.success) throw new BadRequestError('A valid demoId is required');
  const { demoId } = decoded.data;
  await trainerDemosService.checkCanAuthorize(req.user!.id, demoId);
  if (env.STORAGE_PROVIDER === 'local' && req.body.mimeType !== 'video/mp4') {
    throw new BadRequestError('Local demo uploads require an MP4 video (H.264 recommended).');
  }
  const data = await authorizeMedia(req, { purpose: VIDEO_PURPOSE, maxBytes: VIDEO_LIMIT, allowedMimeTypes: VIDEO_TYPES, targetId: demoId });
  return sendSuccess(res, data, 'Demo file upload authorized', 201);
}));
trainerDemosRouter.post('/demos/:id/upload-complete', manage, validateRequest(demoCompleteSchema), asyncHandler(async (req, res) => {
  const data = await trainerDemosService.complete(req.user!.id, String(req.params.id), req.body.uploadId);
  return sendSuccess(res, data, 'Video upload confirmed', ['QUEUED', 'PROCESSING'].includes(data.status) ? 202 : 200);
}));
trainerDemosRouter.get('/demos/:id/processing', manage, validateRequest(demoIdSchema), asyncHandler(async (req, res) => {
  const data = await trainerDemosService.processing(req.user!.id, String(req.params.id));
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, data, 'Processing status');
}));
trainerDemosRouter.post('/demos/:id/process', manage, validateRequest(demoIdSchema), asyncHandler(async (req, res) => {
  const data = await trainerDemosService.retry(req.user!.id, String(req.params.id));
  return sendSuccess(res, data, 'Video processing status', ['QUEUED', 'PROCESSING'].includes(data.status) ? 202 : 200);
}));
trainerDemosRouter.patch('/demos/:id', manage, validateRequest(updateDemoVideoSchema), asyncHandler(trainerDemosController.update));
trainerDemosRouter.delete('/demos/:id', manage, validateRequest(demoIdSchema), asyncHandler(trainerDemosController.remove));
