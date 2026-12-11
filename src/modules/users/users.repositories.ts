import { RoleCode } from '@prisma/client';
import { prisma } from '../../config/database';
import { UsersPrismaModels } from './users.model';
import { UserSummary } from './users.types';

function mapUserSummary(user: {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  roleCode: RoleCode;
  status: UserSummary['status'];
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  adminProfile: { id: string; designation: string; department: string; bio: string | null } | null;
}): UserSummary {
  const roles = [user.roleCode];
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    roles,
    ...(roles.includes(RoleCode.ADMIN)
      ? {
          adminProfile: user.adminProfile
            ? {
                id: user.adminProfile.id,
                designation: user.adminProfile.designation,
                department: user.adminProfile.department,
                bio: user.adminProfile.bio,
              }
            : null,
        }
      : {}),
  };
}

export const usersRepository = {
  async findById(userId: string): Promise<UserSummary | null> {
    const user = await UsersPrismaModels.user.findUnique({
      where: { id: userId },
      include: { adminProfile: true },
    });
    return user ? mapUserSummary(user) : null;
  },

  async findCredentialsById(userId: string) {
    return UsersPrismaModels.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
  },

  async updateBasicDetails(
    userId: string,
    data: {
      fullName?: string;
      phone?: string | null;
      designation?: string;
      department?: string;
      bio?: string | null;
    },
  ) {
    const { designation, department, bio, ...userFields } = data;
    const updatedUser = await prisma.$transaction(async (tx) => {
      const current = await tx.user.update({
        where: { id: userId },
        data: userFields,
        include: { adminProfile: true },
      });

      const isAdmin = current.roleCode === RoleCode.ADMIN;
      if (isAdmin && (designation !== undefined || department !== undefined || bio !== undefined)) {
        await tx.adminProfile.upsert({
          where: { userId },
          update: {
            ...(designation !== undefined ? { designation } : {}),
            ...(department !== undefined ? { department } : {}),
            ...(bio !== undefined ? { bio } : {}),
          },
          create: {
            userId,
            ...(designation ? { designation } : {}),
            ...(department ? { department } : {}),
            ...(bio !== undefined ? { bio } : {}),
          },
        });
        return tx.user.findUniqueOrThrow({
          where: { id: userId },
          include: { adminProfile: true },
        });
      }

      return current;
    });

    return mapUserSummary(updatedUser);
  },

  async updatePasswordHash(userId: string, passwordHash: string) {
    return prisma.$transaction([
      UsersPrismaModels.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      UsersPrismaModels.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  },

  async findActiveSessionsByUserId(userId: string) {
    return UsersPrismaModels.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        userId: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
      },
    });
  },

  async findSessionById(sessionId: string) {
    return UsersPrismaModels.session.findUnique({
      where: { id: sessionId },
      select: { id: true, userId: true, revokedAt: true },
    });
  },

  async revokeUserSession(sessionId: string) {
    return UsersPrismaModels.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
  },
};
