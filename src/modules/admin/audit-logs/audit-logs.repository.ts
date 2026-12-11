import { Prisma } from '@prisma/client';
import { AdminAuditLogPrismaModels } from './audit-logs.model';
import { AdminAuditLogFilter } from './audit-logs.types';

export const adminAuditLogsRepository = {
  async findMany(filter: AdminAuditLogFilter) {
    const where: Prisma.AdminAuditLogWhereInput = filter.targetEntity
      ? { targetEntity: filter.targetEntity }
      : {};

    const [items, total] = await Promise.all([
      AdminAuditLogPrismaModels.adminAuditLog.findMany({
        where,
        include: {
          adminUser: { select: { id: true, email: true, fullName: true } },
        },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        orderBy: { createdAt: 'desc' },
      }),
      AdminAuditLogPrismaModels.adminAuditLog.count({ where }),
    ]);

    return { items, total };
  },
};
