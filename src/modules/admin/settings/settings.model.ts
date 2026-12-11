import { prisma } from '../../../config/database';

export const AdminSettingsPrismaModels = {
  platformSetting: prisma.platformSetting,
  user: prisma.user,
  session: prisma.session,
  adminAuditLog: prisma.adminAuditLog,
} as const;
