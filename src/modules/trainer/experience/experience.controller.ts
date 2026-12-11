import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { trainerExperienceService } from './experience.service';

export const trainerExperienceController = {
  async list(req: Request, res: Response) {
    const data = await trainerExperienceService.list(req.user!.id);
    return sendSuccess(res, data, 'Experience records fetched');
  },

  async create(req: Request, res: Response) {
    const data = await trainerExperienceService.create(req.user!.id, req.body);
    return sendSuccess(res, data, 'Experience added', 201);
  },

  async update(req: Request, res: Response) {
    const data = await trainerExperienceService.update(req.user!.id, String(req.params.id), req.body);
    return sendSuccess(res, data, 'Experience updated');
  },

  async remove(req: Request, res: Response) {
    const data = await trainerExperienceService.remove(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Experience removed');
  },
};
