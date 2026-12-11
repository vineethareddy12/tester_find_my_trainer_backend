import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { adminDashboardService } from './dashboard.service';

export const adminDashboardController = {
  async getOverview(_req: Request, res: Response) {
    const data = await adminDashboardService.getOverview();
    return sendSuccess(res, data, 'Dashboard overview fetched');
  },
};
