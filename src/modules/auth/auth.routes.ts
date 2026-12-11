import { Router } from 'express';
import { sendSuccess } from '../../common/responses';
import { acceptTrainerInvite, acceptTrainerInviteSchema } from './trainer-invite';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate } from '../../middleware/authenticate';
import { authRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validateRequest';
import { authController } from './auth.controller';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './auth.validation';

export const authRouter = Router();

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Public] Register a new Trainer or Applicant account"
 *     description: Creates User (PENDING_VERIFICATION) with roleCode TRAINER or APPLICANT (ADMIN self-registration forbidden), creates TrainerProfile or ApplicantProfile, stores SHA-256 verificationTokenHash directly on users, and dispatches verification email.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, fullName, role]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 8 }
 *               fullName: { type: string }
 *               phone: { type: string }
 *               role: { type: string, enum: [TRAINER, APPLICANT] }
 *               city: { type: string }
 *               primaryExpertise: { type: string, description: "Trainer only" }
 *               applicantType: { type: string, enum: [INDIVIDUAL, CORPORATE], description: "Required when role = APPLICANT" }
 *           examples:
 *             registerIndividualApplicant:
 *               summary: Applicant (Individual)
 *               value:
 *                 email: "aarav.ind@example.com"
 *                 password: "Password123"
 *                 fullName: "Aarav Sharma"
 *                 phone: "+919876543210"
 *                 role: "APPLICANT"
 *                 applicantType: "INDIVIDUAL"
 *                 city: "Bengaluru"
 *             registerCorporateApplicant:
 *               summary: Applicant (Corporate)
 *               value:
 *                 email: "aarav.corp@example.com"
 *                 password: "Password123"
 *                 fullName: "Aarav Mehta"
 *                 phone: "+919811223344"
 *                 role: "APPLICANT"
 *                 applicantType: "CORPORATE"
 *                 city: "Hyderabad"
 *             registerTrainer:
 *               summary: Trainer
 *               value:
 *                 email: "priya.trainer@example.com"
 *                 password: "Password123"
 *                 fullName: "Priya Verma"
 *                 phone: "+919876543211"
 *                 role: "TRAINER"
 *                 city: "Bengaluru"
 *                 primaryExpertise: "Java & Spring Boot"
 *     responses:
 *       201: { description: Registration created and verification email queued }
 *       400: { description: Validation error or invalid password/role }
 *       409: { description: Email already registered }
 *       429: { description: Rate limit exceeded }
 */
authRouter.post('/register', authRateLimiter, validateRequest(registerSchema, true), asyncHandler(authController.register));

/**
 * @openapi
 * /auth/verify-email:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Public] Verify user email address using one-time token"
 *     description: Matches SHA-256 verificationTokenHash on users, clears token fields, and activates User.status = ACTIVE.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token]
 *             properties:
 *               token: { type: string, minLength: 10 }
 *     responses:
 *       200: { description: Email verified successfully }
 *       400: { description: Verification link invalid or expired }
 */
authRouter.post('/verify-email', validateRequest(verifyEmailSchema), asyncHandler(authController.verifyEmail));

/**
 * @openapi
 * /auth/resend-verification:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Public] Re-send email verification link for unverified account"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: Verification email queued if pending }
 *       429: { description: Rate limit exceeded }
 */
authRouter.post('/resend-verification', authRateLimiter, validateRequest(resendVerificationSchema), asyncHandler(authController.resendVerification));

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Public] Authenticate user and start tracked session"
 *     description: Validates credentials with bcrypt, blocks unverified/suspended accounts, creates a Session row (hashed refresh token + tokenFamily), returns 15m JWT accessToken, and sets 7d HttpOnly fmt_refresh_token cookie.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200: { description: Returns access token, user details, and HttpOnly refresh cookie }
 *       401: { description: Invalid email or password }
 *       403: { description: EMAIL_NOT_VERIFIED or account suspended }
 *       429: { description: Rate limit exceeded }
 */
authRouter.post('/login', authRateLimiter, validateRequest(loginSchema), asyncHandler(authController.login));

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Session Cookie] Rotate refresh cookie and issue new 15m JWT access token"
 *     description: Browser sends the HttpOnly fmt_refresh_token cookie automatically after POST /auth/login (no manual token input needed). Validates SHA-256 hash in sessions, rotates token in same tokenFamily, and revokes entire family on reuse attack.
 *     responses:
 *       200: { description: New accessToken issued and fmt_refresh_token cookie rotated }
 *       401: { description: Missing, expired, invalid, or reused refresh session }
 */
authRouter.post('/refresh', asyncHandler(authController.refresh));

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Session Cookie] Logout current device session and revoke refresh token"
 *     responses:
 *       200: { description: Current session revoked and cookie cleared }
 */
authRouter.post('/logout', asyncHandler(authController.logout));

/**
 * @openapi
 * /auth/logout-all:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Authenticated] Revoke all active sessions across all devices"
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: All active user sessions revoked }
 *       401: { description: Unauthorized }
 */
authRouter.post('/logout-all', authenticate, asyncHandler(authController.logoutAll));

/**
 * @openapi
 * /auth/forgot-password:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Public] Request password reset email link"
 *     description: Generates opaque reset token, stores SHA-256 resetTokenHash directly on users, and emails reset link without disclosing account existence.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: Always returns success message to prevent email enumeration }
 *       429: { description: Rate limit exceeded }
 */
authRouter.post('/forgot-password', authRateLimiter, validateRequest(forgotPasswordSchema), asyncHandler(authController.forgotPassword));

/**
 * @openapi
 * /auth/reset-password:
 *   post:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Public] Reset password using email token and revoke all active sessions"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, newPassword]
 *             properties:
 *               token: { type: string, minLength: 10 }
 *               newPassword: { type: string, minLength: 8 }
 *     responses:
 *       200: { description: Password updated and all existing sessions revoked }
 *       400: { description: Reset token invalid/expired or weak password }
 *       429: { description: Rate limit exceeded }
 */
authRouter.post('/reset-password', authRateLimiter, validateRequest(resetPasswordSchema), asyncHandler(authController.resetPassword));

/**
 * @openapi
 * /auth/me:
 *   get:
 *     tags: ["1. Authentication (Public & Session)"]
 *     summary: "[Authenticated] Get current user, role, and merged effective permissions"
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Current user profile and permissions }
 *       401: { description: Unauthorized }
 */
authRouter.get('/me', authenticate, asyncHandler(authController.me));

authRouter.post('/accept-trainer-invite', authRateLimiter, validateRequest(acceptTrainerInviteSchema),
  asyncHandler(async (req, res) => sendSuccess(res,
    await acceptTrainerInvite(req.body.token, req.body.newPassword), 'Trainer invite accepted')));
