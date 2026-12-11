import { RoleCode, UserStatus } from '@prisma/client';

export interface AdminUserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: UserStatus;
  roles: RoleCode[];
  rolePermissions: string[];
  customPermissions: string[];
  deniedPermissions: string[];
  effectivePermissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PlatformSettingDto {
  id: string;
  key: string;
  value: unknown;
  description: string | null;
  updatedAt: string;
}
