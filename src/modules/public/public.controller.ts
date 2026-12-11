import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../common/responses';
import { publicService } from './public.service';
import { PublicDemosFilter, PublicTrainersFilter } from './public.types';

export const publicController = {
  async listTrainers(req: Request, res: Response) {
    const filter = req.query as unknown as PublicTrainersFilter;
    const { items, total } = await publicService.listTrainers(filter);
    return sendSuccess(
      res,
      items,
      'Published trainers fetched',
      200,
      buildPaginationMeta(filter.page, filter.limit, total),
    );
  },

  async getTrainerDetail(req: Request, res: Response) {
    const data = await publicService.getTrainerDetail(String(req.params.id));
    return sendSuccess(res, data, 'Trainer profile fetched');
  },

  async listDemos(req: Request, res: Response) {
    const filter = req.query as unknown as PublicDemosFilter;
    const { items, total } = await publicService.listDemos(filter);
    return sendSuccess(
      res,
      items,
      'Approved skill demos fetched',
      200,
      buildPaginationMeta(filter.page, filter.limit, total),
    );
  },

  async listSkills(_req: Request, res: Response) {
    const data = await publicService.listSkills();
    return sendSuccess(res, data, 'Public skills catalog fetched');
  },

  async submitContact(req: Request, res: Response) {
    const data = await publicService.submitContact(req.body);
    return sendSuccess(res, data, 'Thank you! Your inquiry has been received.', 201);
  },

  async submitTrainerInquiry(req: Request, res: Response) {
    const data = await publicService.submitTrainerInquiry(req.body);
    return sendSuccess(
      res,
      data,
      'Thank you! Our team has received your booking inquiry and will contact you shortly.',
      201,
    );
  },
};
