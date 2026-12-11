import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { trainerDemosService } from './demo-videos.service';

export const trainerDemosController = {
  async list(req: Request, res: Response) {
    const data = await trainerDemosService.list(req.user!.id);
    return sendSuccess(res, data, 'Demo videos fetched');
  },

  async create(req: Request, res: Response) {
    const data = await trainerDemosService.create(req.user!.id, req.body);
    return sendSuccess(res, data, 'Demo video draft created', 201);
  },

  async update(req: Request, res: Response) {
    const data = await trainerDemosService.updateOrReplace(req.user!.id, String(req.params.id), req.body);
    return sendSuccess(res, data, 'Demo video updated');
  },

  async remove(req: Request, res: Response) {
    const data = await trainerDemosService.remove(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Demo video removed');
  },
};
