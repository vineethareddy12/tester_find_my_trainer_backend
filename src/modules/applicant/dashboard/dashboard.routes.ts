import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { APPLICANT_DASHBOARD_CONSTANTS } from './dashboard.constants';
import { applicantDashboardController } from './dashboard.controller';

export const applicantDashboardRouter = Router();

applicantDashboardRouter.get(
  '/dashboard',
  authorizePermissions(APPLICANT_DASHBOARD_CONSTANTS.PERMISSION_VIEW),
  asyncHandler(applicantDashboardController.getSummary),
);

