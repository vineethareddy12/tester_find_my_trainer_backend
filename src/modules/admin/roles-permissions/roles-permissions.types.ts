import { RoleCode } from '@prisma/client';

export interface PermissionRecord {
  id: string;
  code: string;
  module: string;
  description: string | null;
}

export interface RoleWithPermissionsRecord {
  id: string;
  code: RoleCode;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: PermissionRecord[];
}
