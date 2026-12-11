import { CookieOptions, Request, Response } from 'express';
import { sendSuccess } from '../../common/responses';
import { env } from '../../config/env';
import { AUTH_CONSTANTS } from './auth.constants';
import { authService } from './auth.service';

function refreshCookieOptions(expires?: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: `${env.API_PREFIX}/auth`,
    ...(expires ? { expires } : {}),
  };
}

export const authController = {
  async register(req: Request, res: Response) {
    const result = await authService.register(req.body);
    return sendSuccess(res, result, 'Registration successful. Please verify your email address.', 201);
  },

  async verifyEmail(req: Request, res: Response) {
    const result = await authService.verifyEmail(req.body.token);
    return sendSuccess(res, result, 'Email verified successfully');
  },

  async resendVerification(req: Request, res: Response) {
    const result = await authService.resendVerification(req.body.email);
    return sendSuccess(res, result, 'If the account requires verification, a link has been sent.');
  },

  async login(req: Request, res: Response) {
    const { response, refreshToken, refreshExpiresAt } = await authService.login({
      ...req.body,
      userAgent: req.get('user-agent'),
      ipAddress: req.ip,
    });
    res.cookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions(refreshExpiresAt));
    return sendSuccess(res, response, 'Logged in successfully');
  },

  async refresh(req: Request, res: Response) {
    const rawRefreshToken = req.cookies?.[AUTH_CONSTANTS.REFRESH_COOKIE_NAME];
    const { response, refreshToken, refreshExpiresAt } = await authService.refreshSession({
      rawRefreshToken,
      userAgent: req.get('user-agent'),
      ipAddress: req.ip,
    });
    res.cookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions(refreshExpiresAt));
    return sendSuccess(res, response, 'Session refreshed');
  },

  async logout(req: Request, res: Response) {
    const rawRefreshToken = req.cookies?.[AUTH_CONSTANTS.REFRESH_COOKIE_NAME];
    await authService.logout(rawRefreshToken, req.user?.sessionId);
    res.clearCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, refreshCookieOptions());
    return sendSuccess(res, { loggedOut: true }, 'Logged out successfully');
  },

  async logoutAll(req: Request, res: Response) {
    await authService.logoutAll(req.user!.id);
    res.clearCookie(AUTH_CONSTANTS.REFRESH_COOKIE_NAME, refreshCookieOptions());
    return sendSuccess(res, { loggedOut: true }, 'All sessions revoked');
  },

  async forgotPassword(req: Request, res: Response) {
    const result = await authService.forgotPassword(req.body.email);
    return sendSuccess(res, result, 'If an account matches that email, a reset link has been sent.');
  },

  async resetPassword(req: Request, res: Response) {
    const result = await authService.resetPassword(req.body.token, req.body.newPassword);
    return sendSuccess(res, result, 'Password has been reset successfully');
  },

  async me(req: Request, res: Response) {
    const user = await authService.getCurrentUser(req.user!.id);
    return sendSuccess(res, user, 'Current user fetched');
  },
};
