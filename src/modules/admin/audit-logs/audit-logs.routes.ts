import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { ADMIN_AUDIT_LOGS_CONSTANTS } from './audit-logs.constants';
import { adminAuditLogsController } from './audit-logs.controller';
import { listAuditLogsSchema } from './audit-logs.validation';

export const adminAuditLogsRouter = Router();

/**
 * @openapi
 * /admin/audit-logs:
 *   get:
 *     tags: ["5. Admin - Platform Settings & Audit Logs (ADMIN Only)"]
 *     summary: "[ADMIN Only] View immutable Admin audit log entries"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 15, maximum: 100 }
 *       - in: query
 *         name: targetEntity
 *         schema: { type: string, example: "User" }
 *         description: Filter by entity (e.g. User, Role, Permission, PlatformSetting, TrainerProfile)
 *     responses:
 *       200: { description: Paginated AdminAuditLog rows ordered newest-first }
 *       403: { description: Missing admin.settings.manage permission }
 */
adminAuditLogsRouter.get(
  '/audit-logs',
  authorizePermissions(ADMIN_AUDIT_LOGS_CONSTANTS.PERMISSION_VIEW),
  validateRequest(listAuditLogsSchema),
  asyncHandler(adminAuditLogsController.list),
);
