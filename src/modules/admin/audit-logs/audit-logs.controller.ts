import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../../common/responses';
import { adminAuditLogsService } from './audit-logs.service';

export const adminAuditLogsController = {
  async list(req: Request, res: Response) {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 15);
    const { items, total } = await adminAuditLogsService.listAuditLogs({
      page,
      limit,
      targetEntity: req.query.targetEntity as string | undefined,
    });
    return sendSuccess(res, items, 'Audit logs fetched', 200, buildPaginationMeta(page, limit, total));
  },
};
