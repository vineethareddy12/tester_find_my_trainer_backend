import { Request, Response } from 'express';
import { prisma } from '../../../config/database';
import { buildPaginationMeta, sendSuccess } from '../../../common/responses';
import { adminSettingsService } from './settings.service';

export const adminSettingsController = {
  async listUsers(req: Request, res: Response) {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 10);
    const { items, total } = await adminSettingsService.listUsers({
      page,
      limit,
      search: req.query.search as string | undefined,
      role: req.query.role as never,
      status: req.query.status as never,
    });
    const setting = await prisma.platformSetting.findUnique({
      where: { key: 'rbac.user_custom_roles' },
    });
    const customMap = (setting?.value as Record<string, string> | null) ?? {};
    const mappedItems = items.map((u) =>
      customMap[u.id] ? { ...u, roles: [customMap[u.id]] } : u,
    );
    return sendSuccess(res, mappedItems, 'Users fetched', 200, buildPaginationMeta(page, limit, total));
  },

  async updateUserStatus(req: Request, res: Response) {
    const updated = await adminSettingsService.updateUserStatus(
      String(req.params.userId),
      req.body.status,
      req.user!.id,
      req.ip,
    );
    return sendSuccess(res, updated, 'User status updated');
  },

  async updateUserPermissions(req: Request, res: Response) {
    const updated = await adminSettingsService.updateUserPermissions(
      String(req.params.userId),
      req.body.permissions,
      req.user!.id,
      req.ip,
    );
    return sendSuccess(res, updated, 'User custom permissions updated');
  },

  async listSettings(_req: Request, res: Response) {
    const settings = await adminSettingsService.listSettings();
    return sendSuccess(res, settings, 'Platform settings fetched');
  },

  async upsertSetting(req: Request, res: Response) {
    const setting = await adminSettingsService.upsertSetting(
      String(req.params.key),
      req.body.value,
      req.body.description,
      req.user!.id,
      req.ip,
    );
    return sendSuccess(res, setting, 'Platform setting saved');
  },
};
