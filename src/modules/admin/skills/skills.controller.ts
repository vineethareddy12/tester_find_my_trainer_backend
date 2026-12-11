import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { skillsService } from './skills.service';

export const skillsController = {
  async listPublicCategories(_req: Request, res: Response) {
    const data = await skillsService.listCategories(true);
    return sendSuccess(res, data, 'Skill categories fetched');
  },

  async listPublicSkills(_req: Request, res: Response) {
    const data = await skillsService.listSkills(true);
    return sendSuccess(res, data, 'Active skills fetched');
  },

  async listAdminCategories(_req: Request, res: Response) {
    const data = await skillsService.listCategories(false);
    return sendSuccess(res, data, 'All skill categories fetched');
  },

  async createCategory(req: Request, res: Response) {
    const data = await skillsService.createCategory(req.body, req.user!.id);
    return sendSuccess(res, data, 'Skill category created', 201);
  },

  async updateCategory(req: Request, res: Response) {
    const data = await skillsService.updateCategory(String(req.params.id), req.body, req.user!.id);
    return sendSuccess(res, data, 'Skill category updated');
  },

  async deleteCategory(req: Request, res: Response) {
    const result = await skillsService.deleteCategory(String(req.params.id), req.user!.id);
    return sendSuccess(res, result, 'Skill category deleted');
  },

  async listAdminSkills(_req: Request, res: Response) {
    const data = await skillsService.listSkills(false);
    return sendSuccess(res, data, 'All skills fetched');
  },

  async createSkill(req: Request, res: Response) {
    const data = await skillsService.createSkill(req.body, req.user!.id);
    return sendSuccess(res, data, 'Skill created', 201);
  },

  async updateSkill(req: Request, res: Response) {
    const data = await skillsService.updateSkill(String(req.params.id), req.body, req.user!.id);
    return sendSuccess(res, data, 'Skill updated');
  },

  async deleteSkill(req: Request, res: Response) {
    const result = await skillsService.deleteOrDeactivateSkill(String(req.params.id), req.user!.id);
    return sendSuccess(
      res,
      result,
      result.action === 'deactivated'
        ? 'Skill is linked to trainers and was deactivated'
        : 'Skill deleted',
    );
  },
};
