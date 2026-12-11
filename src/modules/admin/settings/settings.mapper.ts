import { Role, User } from '@prisma/client';
import { resolveEffectivePermissions } from '../../auth/auth.mapper';
import { AdminUserDto, PlatformSettingDto } from './settings.dto';

export type AdminUserWithRole = User & {
  role?: Pick<Role, 'code' | 'permissions'> | null;
};

export function toAdminUserDto(user: AdminUserWithRole): AdminUserDto {
  const rolePermissions = user.role?.permissions ?? [];
  const customPermissions = user.customPermissions ?? [];
  const deniedPermissions = user.deniedPermissions ?? [];
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    status: user.status,
    roles: [user.roleCode],
    rolePermissions,
    customPermissions,
    deniedPermissions,
    effectivePermissions: resolveEffectivePermissions(
      rolePermissions,
      customPermissions,
      deniedPermissions,
    ),
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toPlatformSettingDto(setting: {
  id: string;
  key: string;
  value: unknown;
  description: string | null;
  updatedAt: Date;
}): PlatformSettingDto {
  return {
    id: setting.id,
    key: setting.key,
    value: setting.value,
    description: setting.description,
    updatedAt: setting.updatedAt.toISOString(),
  };
}
