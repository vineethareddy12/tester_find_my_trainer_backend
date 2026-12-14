import bcrypt from 'bcrypt';
import { RoleCode, UserStatus } from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  EmailNotVerifiedError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../common/errors';
import { generateOpaqueToken, hashToken, signAccessToken } from '../../common/utils/token.util';
import { logger } from '../../common/services/logger.service';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { emailService } from '../../integrations/email/email.service';
import { AUTH_CONSTANTS, TRAINER_INVITE_PENDING_HASH } from './auth.constants';
import { AuthLoginResponseDto, AuthRegisterResponseDto, AuthUserDto } from './auth.dto';
import {
  extractAuthUserModel,
  toAuthUserDto,
  toLoginResponseDto,
  toRegisterResponseDto,
} from './auth.mapper';
import { AuthUserModel } from './auth.model';
import { authRepository } from './auth.repository';
import { LoginPayload, RefreshSessionPayload, RegisterPayload } from './auth.types';

async function issueSessionTokens(
  authUser: AuthUserModel,
  meta: { userAgent?: string; ipAddress?: string; existingSession?: { id: string; tokenFamily: string } },
): Promise<{ response: AuthLoginResponseDto; refreshToken: string; refreshExpiresAt: Date }> {
  const rawRefreshToken = generateOpaqueToken(48);
  const refreshTokenHash = hashToken(rawRefreshToken);
  const refreshExpiresAt = new Date(
    Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  );

  let sessionId: string;
  if (meta.existingSession) {
    const rotated = await authRepository.rotateSession({
      oldSessionId: meta.existingSession.id,
      userId: authUser.id,
      newRefreshTokenHash: refreshTokenHash,
      tokenFamily: meta.existingSession.tokenFamily,
      expiresAt: refreshExpiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });
    sessionId = rotated.id;
  } else {
    const [, created] = await authRepository.createSession({
      userId: authUser.id,
      refreshTokenHash,
      tokenFamily: generateOpaqueToken(16),
      expiresAt: refreshExpiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });
    sessionId = created.id;
  }

  const accessToken = signAccessToken({
    sub: authUser.id,
    email: authUser.email,
    roles: authUser.roles,
    sessionId,
  });

  return {
    response: toLoginResponseDto(accessToken, authUser),
    refreshToken: rawRefreshToken,
    refreshExpiresAt,
  };
}

export const authService = {
  async register(payload: RegisterPayload): Promise<AuthRegisterResponseDto> {
    if (!AUTH_CONSTANTS.PUBLIC_ALLOWED_ROLES.includes(payload.role)) {
      throw new ForbiddenError('Public registration only supports TRAINER or APPLICANT roles');
    }

    const existing = await authRepository.findUserByEmail(payload.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(payload.password, env.BCRYPT_SALT_ROUNDS);
    const rawToken = generateOpaqueToken(32);
    const verificationExpiresAt = new Date(
      Date.now() + AUTH_CONSTANTS.EMAIL_VERIFICATION_EXPIRY_HOURS * 60 * 60 * 1000,
    );

    const roleCode = payload.role === 'TRAINER' ? RoleCode.TRAINER : RoleCode.APPLICANT;
    const createdUser = await authRepository.createUserWithRoleAndProfile({
      email: payload.email,
      passwordHash,
      fullName: payload.fullName,
      phone: payload.phone,
      roleCode,
      city: payload.city,
      primaryExpertise: payload.primaryExpertise,
      applicantType: payload.applicantType,
      verificationTokenHash: hashToken(rawToken),
      verificationExpiresAt,
    });

    const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${rawToken}`;
    void emailService
      .send({
        to: createdUser.email,
        subject: `Verify your ${env.APP_NAME} account`,
        html: `<p>Hello ${createdUser.fullName},</p><p>Please verify your email by clicking <a href="${verifyUrl}">Verify Email</a>.</p>`,
        text: `Hello ${createdUser.fullName}, verify your email at: ${verifyUrl}`,
        templateKey: 'EMAIL_VERIFICATION',
      })
      .catch((err) => {
        logger.warn('Registration verification email dispatch failed', {
          email: createdUser.email,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return toRegisterResponseDto(createdUser);
  },

  async verifyEmail(rawToken: string): Promise<{ verified: boolean }> {
    const record = await authRepository.findByVerificationTokenHash(hashToken(rawToken));
    if (!record || !record.verificationExpiresAt || record.verificationExpiresAt < new Date()) {
      throw new BadRequestError('Verification link is invalid or has expired');
    }

    await authRepository.markEmailVerified(record.id);
    return { verified: true };
  },

  async resendVerification(email: string): Promise<{ sent: boolean }> {
    const user = await authRepository.findUserByEmail(email);
    if (!user || user.passwordHash === TRAINER_INVITE_PENDING_HASH || user.status !== UserStatus.PENDING_VERIFICATION) {
      return { sent: true };
    }

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(
      Date.now() + AUTH_CONSTANTS.EMAIL_VERIFICATION_EXPIRY_HOURS * 60 * 60 * 1000,
    );
    await authRepository.saveEmailVerificationToken(user.id, hashToken(rawToken), expiresAt);

    const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${rawToken}`;
    void emailService
      .send({
        to: user.email,
        subject: `Verify your ${env.APP_NAME} account`,
        html: `<p>Hello ${user.fullName},</p><p>Verify your email: <a href="${verifyUrl}">Verify Email</a></p>`,
        text: `Verify your email: ${verifyUrl}`,
        templateKey: 'EMAIL_VERIFICATION',
      })
      .catch((err) => {
        logger.warn('Resend verification email failed', {
          email: user.email,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return { sent: true };
  },

  async login(payload: LoginPayload) {
    const userRecord = await authRepository.findUserByEmail(payload.email);
    if (!userRecord) {
      throw new UnauthorizedError(AUTH_CONSTANTS.INVALID_CREDENTIALS_MESSAGE);
    }

    const validPassword = await bcrypt.compare(payload.password, userRecord.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedError(AUTH_CONSTANTS.INVALID_CREDENTIALS_MESSAGE);
    }

    if (userRecord.status === UserStatus.PENDING_VERIFICATION) {
      throw new EmailNotVerifiedError('Please verify your email before logging in');
    }

    if (userRecord.status === UserStatus.SUSPENDED || userRecord.status === UserStatus.INACTIVE) {
      throw new ForbiddenError('Your account is currently suspended or inactive');
    }

    const authUser = extractAuthUserModel(userRecord);
    const customRolesSetting = await prisma.platformSetting.findUnique({
      where: { key: 'rbac.user_custom_roles' },
    });
    const customRoles = (customRolesSetting?.value ?? {}) as Record<string, string>;
    if (customRoles[userRecord.id]) {
      authUser.roleName = customRoles[userRecord.id];
    }
    return issueSessionTokens(authUser, {
      userAgent: payload.userAgent,
      ipAddress: payload.ipAddress,
    });
  },

  async refreshSession(payload: RefreshSessionPayload) {
    if (!payload.rawRefreshToken) {
      throw new UnauthorizedError('Refresh token missing');
    }

    const existing = await authRepository.findSessionByTokenHash(hashToken(payload.rawRefreshToken));
    if (!existing) {
      throw new UnauthorizedError('Invalid refresh session');
    }

    if (existing.revokedAt !== null) {
      await authRepository.revokeTokenFamily(existing.tokenFamily);
      throw new UnauthorizedError(AUTH_CONSTANTS.REUSE_DETECTED_MESSAGE);
    }

    if (existing.expiresAt < new Date()) {
      await authRepository.revokeSessionById(existing.id);
      throw new UnauthorizedError('Refresh session expired');
    }

    const authUser = await authRepository.findUserWithRolesById(existing.userId);
    if (!authUser || authUser.status !== UserStatus.ACTIVE) {
      await authRepository.revokeSessionById(existing.id);
      throw new ForbiddenError('Account is not active');
    }

    return issueSessionTokens(authUser, {
      userAgent: payload.userAgent,
      ipAddress: payload.ipAddress,
      existingSession: { id: existing.id, tokenFamily: existing.tokenFamily },
    });
  },

  async logout(rawRefreshToken?: string, sessionId?: string): Promise<void> {
    if (rawRefreshToken) {
      const existing = await authRepository.findSessionByTokenHash(hashToken(rawRefreshToken));
      if (existing && existing.revokedAt === null) {
        await authRepository.revokeSessionById(existing.id);
      }
      return;
    }
    if (sessionId) {
      await authRepository.revokeSessionById(sessionId);
    }
  },

  async logoutAll(userId: string): Promise<void> {
    await authRepository.revokeAllUserSessions(userId);
  },

  async forgotPassword(email: string): Promise<{ sent: boolean }> {
    const user = await authRepository.findUserByEmail(email);
    if (!user || user.passwordHash === TRAINER_INVITE_PENDING_HASH) {
      return { sent: true };
    }

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(
      Date.now() + AUTH_CONSTANTS.PASSWORD_RESET_EXPIRY_HOURS * 60 * 60 * 1000,
    );
    await authRepository.savePasswordResetToken(user.id, hashToken(rawToken), expiresAt);

    const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
    void emailService
      .send({
        to: user.email,
        subject: `Reset your ${env.APP_NAME} password`,
        html: `<p>Hello ${user.fullName},</p><p>Reset your password: <a href="${resetUrl}">Reset Password</a></p>`,
        text: `Reset your password at: ${resetUrl}`,
        templateKey: 'PASSWORD_RESET',
      })
      .catch((err) => {
        logger.warn('Password reset email dispatch failed', {
          email: user.email,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return { sent: true };
  },

  async resetPassword(rawToken: string, newPassword: string): Promise<{ reset: boolean }> {
    const record = await authRepository.findByResetTokenHash(hashToken(rawToken));
    if (!record || !record.resetExpiresAt || record.resetExpiresAt < new Date()) {
      throw new BadRequestError('Password reset link is invalid or has expired');
    }

    const newHash = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);
    await authRepository.completePasswordReset(record.id, newHash);
    return { reset: true };
  },

  async getCurrentUser(userId: string): Promise<AuthUserDto> {
    const authUser = await authRepository.findUserWithRolesById(userId);
    if (!authUser) throw new NotFoundError('User not found');
    return toAuthUserDto(authUser);
  },
};
