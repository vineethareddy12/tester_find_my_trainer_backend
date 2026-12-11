import bcrypt from 'bcrypt';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../common/errors';
import { env } from '../../config/env';
import { UserDto, UserSessionDto } from './users.dtos';
import { toUserDto } from './users.mappers';
import { usersRepository } from './users.repositories';

function parseUserAgent(ua?: string | null): {
  browser: string;
  os: string;
  isMobile: boolean;
  deviceLabel: string;
} {
  const raw = (ua || '').trim();
  if (!raw) {
    return { browser: 'Unknown Browser', os: 'Unknown Device', isMobile: false, deviceLabel: 'Unknown Device' };
  }

  let browser = 'Browser / API Client';
  if (/Edg\//i.test(raw)) browser = 'Microsoft Edge';
  else if (/OPR\//i.test(raw) || /Opera/i.test(raw)) browser = 'Opera';
  else if (/Chrome\//i.test(raw) && !/Chromium/i.test(raw)) browser = 'Chrome';
  else if (/Firefox\//i.test(raw)) browser = 'Firefox';
  else if (/Safari\//i.test(raw) && !/Chrome\//i.test(raw)) browser = 'Safari';
  else if (/PostmanRuntime|curl|axios|node/i.test(raw)) browser = 'API Client';

  let os = 'Desktop';
  let isMobile = false;
  if (/iPhone/i.test(raw)) {
    os = 'iPhone (iOS)';
    isMobile = true;
  } else if (/iPad/i.test(raw)) {
    os = 'iPad';
    isMobile = true;
  } else if (/Android/i.test(raw)) {
    os = 'Android';
    isMobile = true;
  } else if (/Windows/i.test(raw)) {
    os = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(raw)) {
    os = 'macOS';
  } else if (/Linux/i.test(raw)) {
    os = 'Linux';
  }

  return {
    browser,
    os,
    isMobile,
    deviceLabel: `${browser} on ${os}`,
  };
}

export const usersService = {
  async getMyAccount(userId: string): Promise<UserDto> {
    const user = await usersRepository.findById(userId);
    if (!user) throw new NotFoundError('User not found');
    return toUserDto(user);
  },

  async updateMyAccount(
    userId: string,
    payload: {
      fullName?: string;
      phone?: string | null;
      designation?: string;
      department?: string;
      bio?: string | null;
    },
  ): Promise<UserDto> {
    const updated = await usersRepository.updateBasicDetails(userId, payload);
    return toUserDto(updated);
  },

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ changed: boolean }> {
    const credentials = await usersRepository.findCredentialsById(userId);
    if (!credentials) throw new NotFoundError('User not found');

    const matches = await bcrypt.compare(currentPassword, credentials.passwordHash);
    if (!matches) {
      throw new BadRequestError('Current password is incorrect');
    }

    const newHash = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);
    await usersRepository.updatePasswordHash(userId, newHash);
    return { changed: true };
  },

  async listMySessions(userId: string, currentSessionId?: string): Promise<UserSessionDto[]> {
    const sessions = await usersRepository.findActiveSessionsByUserId(userId);
    return sessions.map((s) => {
      const parsed = parseUserAgent(s.userAgent);
      return {
        id: s.id,
        deviceLabel: parsed.deviceLabel,
        browser: parsed.browser,
        os: parsed.os,
        isMobile: parsed.isMobile,
        ipAddress: s.ipAddress,
        signedInAt: s.createdAt.toISOString(),
        lastActiveAt: s.updatedAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        isCurrent: s.id === currentSessionId,
      };
    });
  },

  async revokeMySession(
    userId: string,
    targetSessionId: string,
    currentSessionId?: string,
  ): Promise<{ revoked: boolean; isCurrentSession: boolean }> {
    const session = await usersRepository.findSessionById(targetSessionId);
    if (!session) throw new NotFoundError('Session not found');
    if (session.userId !== userId) {
      throw new ForbiddenError('You cannot revoke another user’s session');
    }
    if (!session.revokedAt) {
      await usersRepository.revokeUserSession(targetSessionId);
    }
    return {
      revoked: true,
      isCurrentSession: targetSessionId === currentSessionId,
    };
  },
};
