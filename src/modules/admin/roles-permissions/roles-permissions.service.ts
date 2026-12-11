import { ConflictError, NotFoundError } from '../../../common/errors';
import { PermissionDto, RoleDto } from './roles-permissions.dto';
import { toPermissionDto, toRoleDto } from './roles-permissions.mapper';
import { rolesPermissionsRepository } from './roles-permissions.repository';

export const rolesPermissionsService = {
  async listRoles(): Promise<RoleDto[]> {
    const roles = await rolesPermissionsRepository.findAllRolesWithPermissions();
    return roles.map(toRoleDto);
  },

  async listPermissions(moduleFilter?: string): Promise<PermissionDto[]> {
    const perms = await rolesPermissionsRepository.findAllPermissions(moduleFilter);
    return perms.map(toPermissionDto);
  },

  async createPermission(
    payload: { code: string; module: string; description?: string },
    actorAdminId: string,
  ): Promise<PermissionDto> {
    const existing = await rolesPermissionsRepository.findPermissionByCode(payload.code.toLowerCase());
    if (existing) {
      throw new ConflictError(`Permission '${payload.code}' already exists`);
    }
    const created = await rolesPermissionsRepository.createPermission(payload, actorAdminId);
    return toPermissionDto(created);
  },

  async updateRolePermissions(
    roleId: string,
    permissionIds: string[],
    actorAdminId: string,
  ): Promise<RoleDto[]> {
    const role = await rolesPermissionsRepository.findRoleById(roleId);
    if (!role) throw new NotFoundError('Role not found');
    await rolesPermissionsRepository.replaceRolePermissions(roleId, permissionIds, actorAdminId);
    return this.listRoles();
  },
};
