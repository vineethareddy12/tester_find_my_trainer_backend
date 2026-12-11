import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { trainerDashboardService } from './dashboard.service';

export const trainerDashboardController = {
  async getSummary(req: Request, res: Response) {
    const data = await trainerDashboardService.getSummary(req.user!.id);
    return sendSuccess(res, data, 'Trainer dashboard summary fetched');
  },

  async saveOnboardingPreferences(req: Request, res: Response) {
    const data = await trainerDashboardService.saveOnboardingPreferences(req.user!.id, req.body);
    return sendSuccess(res, data, 'Onboarding preferences saved');
  },
};

