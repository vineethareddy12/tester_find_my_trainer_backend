import { z } from 'zod';
import {
  NOTIFICATIONS_DEFAULT_LIMIT,
  NOTIFICATIONS_DEFAULT_PAGE,
  NOTIFICATIONS_MAX_LIMIT,
} from './notifications.constants';

export const listNotificationsSchema = z.object({
  query: z.object({
    unreadOnly: z.preprocess((v) => v === 'true' || v === true, z.boolean().optional()),
    page: z.coerce.number().int().min(1).default(NOTIFICATIONS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(NOTIFICATIONS_MAX_LIMIT).default(NOTIFICATIONS_DEFAULT_LIMIT),
  }),
});

export const notificationIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid notification ID'),
  }),
});

export const updateNotificationTemplateSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid notification template ID'),
  }),
  body: z.object({
    subjectTemplate: z.string().trim().min(3).max(255),
    bodyTemplate: z.string().trim().min(10).max(5000),
    isActive: z.boolean().optional(),
  }),
});

export const listEmailLogsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(NOTIFICATIONS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(NOTIFICATIONS_MAX_LIMIT).default(NOTIFICATIONS_DEFAULT_LIMIT),
    status: z.enum(['SENT', 'FAILED', 'LOGGED']).optional(),
  }),
});
