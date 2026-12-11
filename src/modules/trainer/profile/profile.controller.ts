import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { trainerProfileService } from './profile.service';

export const trainerProfileController = {
  async getProfile(req: Request, res: Response) {
    const data = await trainerProfileService.getMyProfile(req.user!.id);
    return sendSuccess(res, data, 'Trainer profile fetched');
  },

  async updateProfile(req: Request, res: Response) {
    const data = await trainerProfileService.updateMyProfile(req.user!.id, req.body);
    return sendSuccess(res, data, 'Trainer profile updated');
  },

  async addDocument(req: Request, res: Response) {
    const data = await trainerProfileService.addDocument(req.user!.id, req.body);
    return sendSuccess(res, data, 'Document added', 201);
  },

  async deleteDocument(req: Request, res: Response) {
    const data = await trainerProfileService.deleteDocument(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Document removed');
  },
};
