import { Prisma } from '@prisma/client';
import { AdminAuditLogDto } from './audit-logs.dto';

type AuditWithAdmin = Prisma.AdminAuditLogGetPayload<{
  include: { adminUser: { select: { id: true; email: true; fullName: true } } };
}>;

export function toAdminAuditLogDto(log: AuditWithAdmin): AdminAuditLogDto {
  return {
    id: log.id,
    action: log.action,
    targetEntity: log.targetEntity,
    targetId: log.targetId,
    metadata: log.metadata,
    ipAddress: log.ipAddress,
    createdAt: log.createdAt.toISOString(),
    adminUser: log.adminUser,
  };
}
