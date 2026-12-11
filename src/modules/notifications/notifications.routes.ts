import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate } from '../../middleware/authenticate';
import { authorizePermissions } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { notificationsController } from './notifications.controller';
import {
  listEmailLogsSchema,
  listNotificationsSchema,
  notificationIdParamSchema,
  updateNotificationTemplateSchema,
} from './notifications.validation';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get(
  '/',
  validateRequest(listNotificationsSchema),
  asyncHandler(notificationsController.listMine),
);

notificationsRouter.patch(
  '/read-all',
  asyncHandler(notificationsController.markAllRead),
);

notificationsRouter.patch(
  '/:id/read',
  validateRequest(notificationIdParamSchema),
  asyncHandler(notificationsController.markRead),
);

export const adminNotificationsRouter = Router();

adminNotificationsRouter.get(
  '/notifications/templates',
  authorizePermissions('admin.settings.manage'),
  asyncHandler(notificationsController.listTemplates),
);

adminNotificationsRouter.patch(
  '/notifications/templates/:id',
  authorizePermissions('admin.settings.manage'),
  validateRequest(updateNotificationTemplateSchema),
  asyncHandler(notificationsController.updateTemplate),
);

adminNotificationsRouter.get(
  '/notifications/email-logs',
  authorizePermissions('admin.settings.manage'),
  validateRequest(listEmailLogsSchema),
  asyncHandler(notificationsController.listEmailLogs),
);
