import { prisma } from '../../../config/database';

export const RolesPermissionsPrismaModels = {
  role: prisma.role,
  permission: prisma.permission,
  adminAuditLog: prisma.adminAuditLog,
} as const;
