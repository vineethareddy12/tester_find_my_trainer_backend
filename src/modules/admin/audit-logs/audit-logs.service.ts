import { toAdminAuditLogDto } from './audit-logs.mapper';
import { adminAuditLogsRepository } from './audit-logs.repository';
import { AdminAuditLogFilter } from './audit-logs.types';

export const adminAuditLogsService = {
  async listAuditLogs(filter: AdminAuditLogFilter) {
    const { items, total } = await adminAuditLogsRepository.findMany(filter);
    return {
      items: items.map(toAdminAuditLogDto),
      total,
    };
  },
};
