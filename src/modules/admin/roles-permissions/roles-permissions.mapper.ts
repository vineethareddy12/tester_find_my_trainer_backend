import { PermissionDto, RoleDto } from './roles-permissions.dto';
import { PermissionRecord, RoleWithPermissionsRecord } from './roles-permissions.types';

export function toPermissionDto(record: PermissionRecord): PermissionDto {
  return {
    id: record.id,
    code: record.code,
    module: record.module,
    description: record.description,
  };
}

export function toRoleDto(record: RoleWithPermissionsRecord): RoleDto {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    description: record.description,
    isSystem: record.isSystem,
    permissions: record.permissions.map(toPermissionDto),
  };
}
