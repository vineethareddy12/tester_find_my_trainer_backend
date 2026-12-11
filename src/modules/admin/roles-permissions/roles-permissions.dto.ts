import { RoleCode } from '@prisma/client';

export interface PermissionDto {
  id: string;
  code: string;
  module: string;
  description: string | null;
}

export interface RoleDto {
  id: string;
  code: RoleCode;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: PermissionDto[];
}
