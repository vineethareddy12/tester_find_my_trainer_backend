import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { trainerCertificationsService } from './certifications.service';

export const trainerCertificationsController = {
  async list(req: Request, res: Response) {
    const data = await trainerCertificationsService.list(req.user!.id);
    return sendSuccess(res, data, 'Certifications fetched');
  },

  async create(req: Request, res: Response) {
    const data = await trainerCertificationsService.create(req.user!.id, req.body);
    return sendSuccess(res, data, 'Certification added', 201);
  },

  async update(req: Request, res: Response) {
    const data = await trainerCertificationsService.update(req.user!.id, String(req.params.id), req.body);
    return sendSuccess(res, data, 'Certification updated');
  },

  async remove(req: Request, res: Response) {
    const data = await trainerCertificationsService.remove(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Certification removed');
  },
};
