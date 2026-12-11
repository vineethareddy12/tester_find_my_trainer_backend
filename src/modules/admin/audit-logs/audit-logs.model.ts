import { prisma } from '../../../config/database';

export const AdminAuditLogPrismaModels = {
  adminAuditLog: prisma.adminAuditLog,
} as const;
