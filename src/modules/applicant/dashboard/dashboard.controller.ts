import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { applicantDashboardService } from './dashboard.service';

export const applicantDashboardController = {
  async getSummary(req: Request, res: Response) {
    const data = await applicantDashboardService.getSummary(req.user!.id);
    return sendSuccess(res, data, 'Applicant dashboard summary fetched');
  },
};

