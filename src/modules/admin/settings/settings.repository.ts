import { Prisma, UserStatus } from '@prisma/client';
import { prisma } from '../../../config/database';
import { AdminSettingsPrismaModels } from './settings.model';
import { AdminUserListFilter } from './settings.types';

export const adminSettingsRepository = {
  async findUsers(filter: AdminUserListFilter) {
    const where: Prisma.UserWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.role ? { roleCode: filter.role } : {}),
      ...(filter.search
        ? {
            OR: [
              { fullName: { contains: filter.search, mode: 'insensitive' } },
              { email: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      AdminSettingsPrismaModels.user.findMany({
        where,
        include: { role: { select: { code: true, permissions: true } } },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        orderBy: { createdAt: 'desc' },
      }),
      AdminSettingsPrismaModels.user.count({ where }),
    ]);

    return { items, total };
  },

  async findUserById(userId: string) {
    return AdminSettingsPrismaModels.user.findUnique({
      where: { id: userId },
      include: { role: { select: { code: true, permissions: true } } },
    });
  },

  async updateUserStatus(userId: string, status: UserStatus, adminUserId: string, ipAddress?: string) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: { status },
        include: { role: { select: { code: true, permissions: true } } },
      });

      if (status !== UserStatus.ACTIVE) {
        await tx.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: `USER_STATUS_${status}`,
          targetEntity: 'User',
          targetId: userId,
          metadata: { status },
          ipAddress,
        },
      });

      return updated;
    });
  },

  async updateUserPermissions(
    userId: string,
    permissionIdentifiers: string[],
    adminUserId: string,
    ipAddress?: string,
  ) {
    const validPerms = await prisma.permission.findMany({
      where: {
        OR: [{ id: { in: permissionIdentifiers } }, { code: { in: permissionIdentifiers } }],
      },
      select: { code: true },
    });
    const resolvedCodes = Array.from(new Set(validPerms.map((p) => p.code)));

    return prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        include: { role: { select: { code: true, permissions: true } } },
      });
      const rolePermissions = existing.role?.permissions ?? [];
      const roleSet = new Set(rolePermissions);
      const selectedSet = new Set(resolvedCodes);
      const customPermissions = resolvedCodes.filter((code) => !roleSet.has(code));
      const deniedPermissions = rolePermissions.filter((code) => !selectedSet.has(code));

      const updated = await tx.user.update({
        where: { id: userId },
        data: { customPermissions, deniedPermissions },
        include: { role: { select: { code: true, permissions: true } } },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'USER_PERMISSIONS_UPDATED',
          targetEntity: 'User',
          targetId: userId,
          metadata: { customPermissions, deniedPermissions },
          ipAddress,
        },
      });

      return updated;
    });
  },

  async listPlatformSettings() {
    return AdminSettingsPrismaModels.platformSetting.findMany({ orderBy: { key: 'asc' } });
  },

  async upsertPlatformSetting(
    key: string,
    value: Prisma.InputJsonValue,
    description: string | undefined,
    adminUserId: string,
    ipAddress?: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const setting = await tx.platformSetting.upsert({
        where: { key },
        update: { value, ...(description !== undefined ? { description } : {}) },
        create: { key, value, description },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'PLATFORM_SETTING_UPDATED',
          targetEntity: 'PlatformSetting',
          targetId: setting.id,
          metadata: { key, value },
          ipAddress,
        },
      });

      return setting;
    });
  },
};
