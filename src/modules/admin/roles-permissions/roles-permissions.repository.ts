import { prisma } from '../../../config/database';
import { RolesPermissionsPrismaModels } from './roles-permissions.model';
import { PermissionRecord, RoleWithPermissionsRecord } from './roles-permissions.types';

export const rolesPermissionsRepository = {
  async findAllRolesWithPermissions(): Promise<RoleWithPermissionsRecord[]> {
    const [roles, allPerms] = await Promise.all([
      RolesPermissionsPrismaModels.role.findMany({ orderBy: { code: 'asc' } }),
      RolesPermissionsPrismaModels.permission.findMany({
        orderBy: [{ module: 'asc' }, { code: 'asc' }],
        select: { id: true, code: true, module: true, description: true },
      }),
    ]);

    const permByCode = new Map(allPerms.map((p) => [p.code, p]));
    return roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      permissions: r.permissions
        .map((code) => permByCode.get(code))
        .filter((p): p is PermissionRecord => Boolean(p))
        .map((p) => ({
          id: p.id,
          code: p.code,
          module: p.module,
          description: p.description,
        })),
    }));
  },

  async findAllPermissions(moduleFilter?: string): Promise<PermissionRecord[]> {
    return RolesPermissionsPrismaModels.permission.findMany({
      where: moduleFilter ? { module: moduleFilter } : undefined,
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
      select: { id: true, code: true, module: true, description: true },
    });
  },

  async findPermissionByCode(code: string) {
    return RolesPermissionsPrismaModels.permission.findUnique({ where: { code } });
  },

  async createPermission(
    data: { code: string; module: string; description?: string },
    actorAdminId: string,
  ): Promise<PermissionRecord> {
    return prisma.$transaction(async (tx) => {
      const created = await tx.permission.create({
        data: {
          code: data.code.toLowerCase(),
          module: data.module.toLowerCase(),
          description: data.description,
        },
        select: { id: true, code: true, module: true, description: true },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: actorAdminId,
          action: 'PERMISSION_CREATED',
          targetEntity: 'Permission',
          targetId: created.id,
          metadata: { code: created.code, module: created.module },
        },
      });

      return created;
    });
  },

  async resolvePermissionCodes(identifiers: string[]): Promise<string[]> {
    const allPerms = await RolesPermissionsPrismaModels.permission.findMany({
      where: {
        OR: [{ id: { in: identifiers } }, { code: { in: identifiers } }],
      },
      select: { code: true },
    });
    return Array.from(new Set(allPerms.map((p) => p.code)));
  },

  async findRoleById(roleId: string) {
    return RolesPermissionsPrismaModels.role.findUnique({ where: { id: roleId } });
  },

  async replaceRolePermissions(roleId: string, identifiers: string[], actorAdminId: string) {
    const resolvedCodes = await this.resolvePermissionCodes(identifiers);

    return prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id: roleId },
        data: { permissions: resolvedCodes },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId: actorAdminId,
          action: 'ROLE_PERMISSIONS_UPDATED',
          targetEntity: 'Role',
          targetId: roleId,
          metadata: { permissions: resolvedCodes },
        },
      });
    });
  },
};
