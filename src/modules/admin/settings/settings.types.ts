import { RoleCode, UserStatus } from '@prisma/client';

export interface AdminUserListFilter {
  page: number;
  limit: number;
  search?: string;
  role?: RoleCode;
  status?: UserStatus;
}
