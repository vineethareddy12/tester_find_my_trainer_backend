import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { ADMIN_SETTINGS_CONSTANTS } from './settings.constants';
import { adminSettingsController } from './settings.controller';
import {
  listAdminUsersSchema,
  updateUserPermissionsSchema,
  updateUserStatusSchema,
  upsertPlatformSettingSchema,
} from './settings.validation';

export const adminSettingsRouter = Router();

adminSettingsRouter.use(['/settings', '/users'], authorizePermissions(ADMIN_SETTINGS_CONSTANTS.PERMISSION_MANAGE));

/**
 * @openapi
 * /admin/users:
 *   get:
 *     tags: ["4. Admin - User Access & Approvals (ADMIN Only)"]
 *     summary: "[ADMIN Only] List & filter platform users across ADMIN, TRAINER, and APPLICANT"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10, maximum: 100 }
 *       - in: query
 *         name: role
 *         schema: { type: string, enum: [ADMIN, TRAINER, APPLICANT] }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PENDING_VERIFICATION, ACTIVE, SUSPENDED, INACTIVE] }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200: { description: Paginated users with roles and customPermissions }
 */
adminSettingsRouter.get(
  '/users',
  validateRequest(listAdminUsersSchema),
  asyncHandler(adminSettingsController.listUsers),
);

/**
 * @openapi
 * /admin/users/{userId}/status:
 *   patch:
 *     tags: ["4. Admin - User Access & Approvals (ADMIN Only)"]
 *     summary: "[ADMIN Only] Activate, suspend, or deactivate any user account"
 *     description: Setting status to SUSPENDED or INACTIVE revokes all active Session rows immediately.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [ACTIVE, SUSPENDED, INACTIVE] }
 *     responses:
 *       200: { description: User status updated and audited }
 */
adminSettingsRouter.patch(
  '/users/:userId/status',
  validateRequest(updateUserStatusSchema),
  asyncHandler(adminSettingsController.updateUserStatus),
);

/**
 * @openapi
 * /admin/users/{userId}/permissions:
 *   put:
 *     tags: ["3. Admin - Roles & Permissions (ADMIN Only)"]
 *     summary: "[ADMIN Only] Set exact permissions for an individual user (add extra or revoke role defaults)"
 *     description: Computes customPermissions (extra grants beyond role baseline) and deniedPermissions (role defaults revoked for this user) validated against the permissions table. Combined with roles.permissions at login and API request authentication.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [permissions]
 *             properties:
 *               permissions:
 *                 type: array
 *                 items: { type: string }
 *                 example: ["trainer.bookings.view", "trainer.bookings.respond"]
 *     responses:
 *       200: { description: User customPermissions updated }
 *       404: { description: User not found }
 */
adminSettingsRouter.put(
  '/users/:userId/permissions',
  validateRequest(updateUserPermissionsSchema),
  asyncHandler(adminSettingsController.updateUserPermissions),
);

/**
 * @openapi
 * /admin/settings:
 *   get:
 *     tags: ["5. Admin - Platform Settings & Audit Logs (ADMIN Only)"]
 *     summary: "[ADMIN Only] List all global platform governance settings"
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Platform settings list }
 */
adminSettingsRouter.get('/settings', asyncHandler(adminSettingsController.listSettings));

/**
 * @openapi
 * /admin/settings/{key}:
 *   put:
 *     tags: ["5. Admin - Platform Settings & Audit Logs (ADMIN Only)"]
 *     summary: "[ADMIN Only] Manually edit or create a platform governance setting"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: key
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [value]
 *             properties:
 *               value: { type: object, example: { "enabled": true } }
 *               description: { type: string }
 *     responses:
 *       200: { description: Platform setting saved }
 */
adminSettingsRouter.put(
  '/settings/:key',
  validateRequest(upsertPlatformSettingSchema),
  asyncHandler(adminSettingsController.upsertSetting),
);
