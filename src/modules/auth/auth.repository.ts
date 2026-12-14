import { ApplicantType, RoleCode, UserStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { extractAuthUserModel } from './auth.mapper';
import { AuthPrismaModels, AuthUserModel, userWithRbacInclude } from './auth.model';

export const authRepository = {
  async findUserByEmail(email: string) {
    return AuthPrismaModels.user.findUnique({
      where: { email: email.toLowerCase() },
      include: userWithRbacInclude,
    });
  },

  async findUserWithRolesById(userId: string): Promise<AuthUserModel | null> {
    const user = await AuthPrismaModels.user.findUnique({
      where: { id: userId },
      include: userWithRbacInclude,
    });
    if (!user) return null;
    const model = extractAuthUserModel(user);
    const customRolesSetting = await prisma.platformSetting.findUnique({
      where: { key: 'rbac.user_custom_roles' },
    });
    const customRoles = (customRolesSetting?.value ?? {}) as Record<string, string>;
    if (customRoles[user.id]) {
      model.roleName = customRoles[user.id];
    }
    return model;
  },

  async createUserWithRoleAndProfile(params: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone?: string;
    roleCode: RoleCode;
    city?: string;
    primaryExpertise?: string;
    applicantType?: ApplicantType;
    verificationTokenHash: string;
    verificationExpiresAt: Date;
  }): Promise<AuthUserModel> {
    return prisma.$transaction(async (tx) => {
      await tx.role.findUniqueOrThrow({ where: { code: params.roleCode } });

      const user = await tx.user.create({
        data: {
          email: params.email.toLowerCase(),
          passwordHash: params.passwordHash,
          fullName: params.fullName,
          phone: params.phone,
          roleCode: params.roleCode,
          status: UserStatus.PENDING_VERIFICATION,
          verificationTokenHash: params.verificationTokenHash,
          verificationExpiresAt: params.verificationExpiresAt,
          ...(params.roleCode === RoleCode.TRAINER
            ? {
                trainerProfile: {
                  create: {
                    city: params.city,
                    primaryExpertise: params.primaryExpertise,
                  },
                },
              }
            : {}),
          ...(params.roleCode === RoleCode.APPLICANT
            ? {
                applicantProfile: {
                  create: {
                    applicantType: params.applicantType ?? ApplicantType.INDIVIDUAL,
                    city: params.city,
                  },
                },
              }
            : {}),
        },
        include: userWithRbacInclude,
      });

      return extractAuthUserModel(user);
    });
  },

  async saveEmailVerificationToken(userId: string, verificationTokenHash: string, verificationExpiresAt: Date) {
    return AuthPrismaModels.user.update({
      where: { id: userId },
      data: { verificationTokenHash, verificationExpiresAt },
    });
  },

  async findByVerificationTokenHash(verificationTokenHash: string) {
    return AuthPrismaModels.user.findUnique({
      where: { verificationTokenHash },
      select: { id: true, verificationExpiresAt: true },
    });
  },

  async markEmailVerified(userId: string) {
    return AuthPrismaModels.user.update({
      where: { id: userId },
      data: {
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        verificationTokenHash: null,
        verificationExpiresAt: null,
      },
    });
  },

  async createSession(params: {
    userId: string;
    refreshTokenHash: string;
    tokenFamily: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }) {
    return prisma.$transaction([
      AuthPrismaModels.user.update({
        where: { id: params.userId },
        data: { lastLoginAt: new Date() },
      }),
      AuthPrismaModels.session.create({
        data: {
          userId: params.userId,
          refreshTokenHash: params.refreshTokenHash,
          tokenFamily: params.tokenFamily,
          expiresAt: params.expiresAt,
          userAgent: params.userAgent,
          ipAddress: params.ipAddress,
        },
      }),
    ]);
  },

  async findSessionByTokenHash(refreshTokenHash: string) {
    return AuthPrismaModels.session.findUnique({ where: { refreshTokenHash } });
  },

  async revokeSessionById(sessionId: string) {
    return AuthPrismaModels.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
  },

  async revokeTokenFamily(tokenFamily: string) {
    return AuthPrismaModels.session.updateMany({
      where: { tokenFamily, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async revokeAllUserSessions(userId: string) {
    return AuthPrismaModels.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async rotateSession(params: {
    oldSessionId: string;
    userId: string;
    newRefreshTokenHash: string;
    tokenFamily: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      await tx.session.update({
        where: { id: params.oldSessionId },
        data: { revokedAt: new Date() },
      });
      return tx.session.create({
        data: {
          userId: params.userId,
          refreshTokenHash: params.newRefreshTokenHash,
          tokenFamily: params.tokenFamily,
          expiresAt: params.expiresAt,
          userAgent: params.userAgent,
          ipAddress: params.ipAddress,
        },
      });
    });
  },

  async savePasswordResetToken(userId: string, resetTokenHash: string, resetExpiresAt: Date) {
    return AuthPrismaModels.user.update({
      where: { id: userId },
      data: { resetTokenHash, resetExpiresAt },
    });
  },

  async findByResetTokenHash(resetTokenHash: string) {
    return AuthPrismaModels.user.findUnique({
      where: { resetTokenHash },
      select: { id: true, resetExpiresAt: true },
    });
  },

  async completePasswordReset(userId: string, newPasswordHash: string) {
    return prisma.$transaction([
      AuthPrismaModels.user.update({
        where: { id: userId },
        data: {
          passwordHash: newPasswordHash,
          resetTokenHash: null,
          resetExpiresAt: null,
        },
      }),
      AuthPrismaModels.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  },
};
