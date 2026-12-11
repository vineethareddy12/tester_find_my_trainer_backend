import { Request, Response } from 'express';
import { sendSuccess } from '../../common/responses';
import { env } from '../../config/env';
import { AUTH_CONSTANTS } from '../auth/auth.constants';
import { usersService } from './users.services';

export const usersController = {
  async getMe(req: Request, res: Response) {
    const user = await usersService.getMyAccount(req.user!.id);
    return sendSuccess(res, user, 'Account details fetched');
  },

  async updateMe(req: Request, res: Response) {
    const user = await usersService.updateMyAccount(req.user!.id, req.body);
    return sendSuccess(res, user, 'Account details updated');
  },

  async changePassword(req: Request, res: Response) {
    const result = await usersService.changePassword(
      req.user!.id,
      req.body.currentPassword,
      req.body.newPassword,
    );
    res.clearCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAME_SITE,
      path: `${env.API_PREFIX}/auth`,
    });
    return sendSuccess(
      res,
      { ...result, requiresRelogin: true },
      'Password changed successfully. Please sign in again.',
    );
  },

  async listSessions(req: Request, res: Response) {
    const sessions = await usersService.listMySessions(req.user!.id, req.user!.sessionId);
    return sendSuccess(res, sessions, 'Active sessions fetched');
  },

  async revokeSession(req: Request, res: Response) {
    const result = await usersService.revokeMySession(
      req.user!.id,
      String(req.params.sessionId),
      req.user!.sessionId,
    );
    if (result.isCurrentSession) {
      res.clearCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAME_SITE,
        path: `${env.API_PREFIX}/auth`,
      });
    }
    return sendSuccess(
      res,
      { ...result, requiresRelogin: result.isCurrentSession },
      result.isCurrentSession ? 'Current session signed out' : 'Device session signed out',
    );
  },
};
