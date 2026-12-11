import { Router } from 'express';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { reportsController } from './reports.controller';
import { reportsExportQuerySchema, reportsSummaryQuerySchema } from './reports.validation';

export const adminReportsRouter = Router();

adminReportsRouter.get(
  '/reports/summary',
  authorizePermissions('admin.reports.view'),
  validateRequest(reportsSummaryQuerySchema),
  reportsController.getSummary,
);

adminReportsRouter.get(
  '/reports/export',
  authorizePermissions('admin.reports.view'),
  validateRequest(reportsExportQuerySchema),
  reportsController.exportCsv,
);
