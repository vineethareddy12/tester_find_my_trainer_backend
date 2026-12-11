import { RoleCode, UserStatus } from '@prisma/client';

export interface AdminProfileSummary {
  id: string;
  designation: string;
  department: string;
  bio: string | null;
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: RoleCode[];
  adminProfile?: AdminProfileSummary | null;
}
