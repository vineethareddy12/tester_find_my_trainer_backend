import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { trainerSkillsService } from './skills.service';

export const trainerSkillsController = {
  async list(req: Request, res: Response) {
    const data = await trainerSkillsService.list(req.user!.id);
    return sendSuccess(res, data, 'Trainer skills fetched');
  },

  async create(req: Request, res: Response) {
    const data = await trainerSkillsService.create(req.user!.id, req.body);
    return sendSuccess(res, data, 'Skill added', 201);
  },

  async update(req: Request, res: Response) {
    const data = await trainerSkillsService.update(req.user!.id, String(req.params.id), req.body);
    return sendSuccess(res, data, 'Skill updated');
  },

  async remove(req: Request, res: Response) {
    const data = await trainerSkillsService.remove(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Skill removed');
  },
};
