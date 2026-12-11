import { NextFunction, Request, Response } from 'express';
import { UserStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { ForbiddenError, UnauthorizedError } from '../common/errors';
import { verifyAccessToken } from '../common/utils/token.util';
import { resolveEffectivePermissions } from '../modules/auth/auth.mapper';

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifyAccessToken(token);

    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
    });

    if (!session || session.revokedAt !== null || session.expiresAt < new Date()) {
      throw new UnauthorizedError('Session is invalid or has expired');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        role: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('Account not found');
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.INACTIVE) {
      throw new ForbiddenError('Your account is suspended or inactive');
    }

    if (user.status === UserStatus.PENDING_VERIFICATION) {
      throw new ForbiddenError('Please verify your email address before continuing');
    }

    const effectivePermissions = resolveEffectivePermissions(
      user.role.permissions,
      user.customPermissions,
      user.deniedPermissions,
    );

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: [user.role.code],
      permissions: effectivePermissions,
      sessionId: session.id,
    };

    next();
  } catch (error) {
    if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
      next(error);
      return;
    }
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}
