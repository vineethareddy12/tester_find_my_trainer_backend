import { RoleCode, UserStatus } from '@prisma/client';

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: UserStatus;
  emailVerifiedAt: string | null;
  roles: RoleCode[];
  roleName?: string;
  permissions: string[];
}

export interface AuthRegisterResponseDto {
  user: AuthUserDto;
  verificationRequired: boolean;
}

export interface AuthLoginResponseDto {
  accessToken: string;
  user: AuthUserDto;
}
