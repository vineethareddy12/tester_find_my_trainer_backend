import { RoleCode, UserStatus } from '@prisma/client';

export interface AdminProfileDto {
  id: string;
  designation: string;
  department: string;
  bio: string | null;
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: UserStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  roles: RoleCode[];
  adminProfile?: AdminProfileDto | null;
}

export interface UserSessionDto {
  id: string;
  deviceLabel: string;
  browser: string;
  os: string;
  isMobile: boolean;
  ipAddress: string | null;
  signedInAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}
