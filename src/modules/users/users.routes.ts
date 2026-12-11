import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate } from '../../middleware/authenticate';
import { validateRequest } from '../../middleware/validateRequest';
import { usersController } from './users.controllers';
import {
  changePasswordSchema,
  sessionIdParamSchema,
  updateMyAccountSchema,
} from './users.validations';

export const usersRouter = Router();

usersRouter.use(authenticate);

/**
 * @openapi
 * /users/me:
 *   get:
 *     tags: ["2. My Account & Profile (All Logged-In Users)"]
 *     summary: "[Authenticated] Get current user identity (+ AdminProfile when ADMIN)"
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Account details fetched }
 *       401: { description: Unauthorized }
 */
usersRouter.get('/me', asyncHandler(usersController.getMe));

/**
 * @openapi
 * /users/me:
 *   patch:
 *     tags: ["2. My Account & Profile (All Logged-In Users)"]
 *     summary: "[Authenticated] Update basic account fields (+ AdminProfile fields when ADMIN)"
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fullName: { type: string }
 *               phone: { type: string, nullable: true }
 *               designation: { type: string, description: "Admin only" }
 *               department: { type: string, description: "Admin only" }
 *               bio: { type: string, nullable: true, description: "Admin only" }
 *     responses:
 *       200: { description: Account details updated }
 *       401: { description: Unauthorized }
 */
usersRouter.patch('/me', validateRequest(updateMyAccountSchema), asyncHandler(usersController.updateMe));

/**
 * @openapi
 * /users/me/change-password:
 *   post:
 *     tags: ["2. My Account & Profile (All Logged-In Users)"]
 *     summary: "[Authenticated] Change current password and revoke all device sessions"
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string, minLength: 8 }
 *     responses:
 *       200: { description: Password updated and active sessions revoked }
 *       400: { description: Incorrect current password or weak new password }
 *       401: { description: Unauthorized }
 */
usersRouter.post(
  '/me/change-password',
  validateRequest(changePasswordSchema),
  asyncHandler(usersController.changePassword),
);

/**
 * @openapi
 * /users/me/sessions:
 *   get:
 *     tags: ["2. My Account & Profile (All Logged-In Users)"]
 *     summary: "[Authenticated] List all active logged-in devices/sessions for the current user"
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: List of active device sessions with browser, OS, IP, timestamps, and isCurrent flag }
 *       401: { description: Unauthorized }
 */
usersRouter.get('/me/sessions', asyncHandler(usersController.listSessions));

/**
 * @openapi
 * /users/me/sessions/{sessionId}:
 *   delete:
 *     tags: ["2. My Account & Profile (All Logged-In Users)"]
 *     summary: "[Authenticated] Sign out a specific device session"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Device session revoked }
 *       403: { description: Cannot revoke another user's session }
 *       404: { description: Session not found }
 */
usersRouter.delete(
  '/me/sessions/:sessionId',
  validateRequest(sessionIdParamSchema),
  asyncHandler(usersController.revokeSession),
);
