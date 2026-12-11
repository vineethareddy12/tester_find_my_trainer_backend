import { Request, Response } from 'express';
import { sendSuccess } from '../../common/responses';
import { uploadsService } from './uploads.service';

export const uploadsController = {
  async uploadImage(req: Request, res: Response) {
    const result = await uploadsService.uploadImage(req.file);
    return sendSuccess(res, result, 'Image uploaded', 201);
  },

  async uploadDocument(req: Request, res: Response) {
    const result = await uploadsService.uploadDocument(req.file);
    return sendSuccess(res, result, 'Document uploaded', 201);
  },

  async uploadVideo(req: Request, res: Response) {
    const result = await uploadsService.uploadVideo(req.file);
    return sendSuccess(res, result, 'Video uploaded', 201);
  },

  async getSignature(req: Request, res: Response) {
    const rawType = String(req.query.type || 'image');
    const type = rawType === 'video' || rawType === 'document' ? rawType : 'image';
    const result = uploadsService.getUploadSignature(type);
    return sendSuccess(res, result, 'Upload signature generated');
  },
};
