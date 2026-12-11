import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../common/responses';
import { notificationsService } from './notifications.service';

export const notificationsController = {
  async listMine(req: Request, res: Response) {
    const query = req.query as unknown as {
      unreadOnly?: boolean;
      page: number;
      limit: number;
    };
    const { items, total, unreadCount } = await notificationsService.listMyNotifications({
      userId: req.user!.id,
      unreadOnly: query.unreadOnly,
      page: query.page,
      limit: query.limit,
    });

    return sendSuccess(
      res,
      { items, unreadCount },
      'Notifications fetched',
      200,
      buildPaginationMeta(query.page, query.limit, total),
    );
  },

  async markRead(req: Request, res: Response) {
    const data = await notificationsService.markRead(String(req.params.id), req.user!.id);
    return sendSuccess(res, data, 'Notification marked as read');
  },

  async markAllRead(req: Request, res: Response) {
    const data = await notificationsService.markAllRead(req.user!.id);
    return sendSuccess(res, data, 'All notifications marked as read');
  },

  async listTemplates(_req: Request, res: Response) {
    const data = await notificationsService.listTemplates();
    return sendSuccess(res, data, 'Notification templates loaded');
  },

  async updateTemplate(req: Request, res: Response) {
    const data = await notificationsService.updateTemplate(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    return sendSuccess(res, data, 'Notification template updated');
  },

  async listEmailLogs(req: Request, res: Response) {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const status = req.query.status as string | undefined;
    const { items, total } = await notificationsService.listEmailLogs(page, limit, status);
    return sendSuccess(
      res,
      items,
      'Email delivery logs loaded',
      200,
      buildPaginationMeta(page, limit, total),
    );
  },
};
