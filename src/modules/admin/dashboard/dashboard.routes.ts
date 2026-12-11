import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { ADMIN_DASHBOARD_CONSTANTS } from './dashboard.constants';
import { adminDashboardController } from './dashboard.controller';

export const adminDashboardRouter = Router();

adminDashboardRouter.get(
  '/dashboard-overview',
  authorizePermissions(ADMIN_DASHBOARD_CONSTANTS.PERMISSION_VIEW),
  asyncHandler(adminDashboardController.getOverview),
);
