import { Router } from 'express';
import multer from 'multer';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate } from '../../middleware/authenticate';
import { UPLOADS_CONSTANTS } from './uploads.constants';
import { uploadsController } from './uploads.controller';

const uploadMemory = (maxBytes: number) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes },
  });

export const uploadsRouter = Router();

uploadsRouter.use(authenticate);

uploadsRouter.get('/signature', asyncHandler(uploadsController.getSignature));

uploadsRouter.post(
  '/image',
  uploadMemory(UPLOADS_CONSTANTS.IMAGE_MAX_BYTES).single('file'),
  asyncHandler(uploadsController.uploadImage),
);

uploadsRouter.post(
  '/document',
  uploadMemory(UPLOADS_CONSTANTS.DOCUMENT_MAX_BYTES).single('file'),
  asyncHandler(uploadsController.uploadDocument),
);

uploadsRouter.post(
  '/video',
  uploadMemory(UPLOADS_CONSTANTS.VIDEO_MAX_BYTES).single('file'),
  asyncHandler(uploadsController.uploadVideo),
);
