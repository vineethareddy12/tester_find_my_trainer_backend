import { Prisma, RoleCode, UserStatus } from '@prisma/client';
import { prisma } from '../../config/database';

export const userWithRbacInclude = {
  role: true,
} satisfies Prisma.UserInclude;

export type PrismaUserWithRbac = Prisma.UserGetPayload<{ include: typeof userWithRbacInclude }>;

export interface AuthUserModel {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  roles: RoleCode[];
  roleName?: string;
  permissions: string[];
}

export const AuthPrismaModels = {
  user: prisma.user,
  role: prisma.role,
  session: prisma.session,
  adminProfile: prisma.adminProfile,
  trainerProfile: prisma.trainerProfile,
  applicantProfile: prisma.applicantProfile,
} as const;
