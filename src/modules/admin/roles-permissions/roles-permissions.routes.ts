import { Router } from 'express';
import { prisma } from '../../../config/database';
import { env } from '../../../config/env';
import { emailService } from '../../../integrations/email/email.service';
import bcrypt from 'bcrypt';
import { sendSuccess } from '../../../common/responses';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { ROLES_PERMISSIONS_CONSTANTS } from './roles-permissions.constants';
import { rolesPermissionsController } from './roles-permissions.controller';
import {
  createPermissionSchema,
  listPermissionsQuerySchema,
  updateRolePermissionsSchema,
} from './roles-permissions.validation';

export const rolesPermissionsRouter = Router();

rolesPermissionsRouter.use(['/roles', '/permissions', '/users'], authorizePermissions(ROLES_PERMISSIONS_CONSTANTS.PERMISSION_REQUIRED));

/**
 * @openapi
 * /admin/roles:
 *   get:
 *     tags: ["3. Admin - Roles & Permissions (ADMIN Only)"]
 *     summary: "[ADMIN Only] List all roles (ADMIN, TRAINER, APPLICANT) and assigned permissions"
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Roles and granted permissions }
 *       403: { description: Missing admin.settings.manage permission }
 */
rolesPermissionsRouter.get(
  '/roles',
  asyncHandler(async (_req, res) => {
    const builtIn = await prisma.role.findMany({
      orderBy: { code: 'asc' },
    });

    const formattedBuiltIn = builtIn.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      permissions: r.permissions.map((code) => ({ id: code, code })),
    }));

    const setting = await prisma.platformSetting.findUnique({
      where: { key: 'rbac.custom_roles' },
    });
    const customRoles = Array.isArray(setting?.value)
      ? (
          setting!.value as Array<{
            id: string;
            name: string;
            description: string | null;
            permissions: string[];
          }>
        ).map((cr) => ({
          id: cr.id,
          code: 'CUSTOM',
          name: cr.name,
          description: cr.description,
          permissions: cr.permissions.map((code) => ({ id: code, code })),
        }))
      : [];

    return sendSuccess(res, [...formattedBuiltIn, ...customRoles], 'Roles fetched');
  }),
);

rolesPermissionsRouter.post(
  '/roles',
  asyncHandler(async (req, res) => {
    const { name, description, permissions } = req.body as {
      name: string;
      description?: string;
      permissions?: string[];
    };

    const setting = await prisma.platformSetting.findUnique({
      where: { key: 'rbac.custom_roles' },
    });
    const existingRoles = Array.isArray(setting?.value)
      ? (setting!.value as Array<{ id: string; name: string; description: string | null; permissions: string[] }>)
      : [];

    const newRole = {
      id: `custom-${Date.now()}`,
      name: name.trim(),
      description: description?.trim() || null,
      permissions: Array.isArray(permissions) ? permissions : [],
    };

    await prisma.platformSetting.upsert({
      where: { key: 'rbac.custom_roles' },
      update: { value: [...existingRoles, newRole] },
      create: { key: 'rbac.custom_roles', value: [...existingRoles, newRole] },
    });

    return sendSuccess(res, newRole, 'Role created', 201);
  }),
);

rolesPermissionsRouter.post(
  '/roles/:roleId/invite',
  asyncHandler(async (req, res) => {
    const roleId = String(req.params.roleId);
    const { fullName, email } = req.body as { fullName: string; email: string };

    let targetRoleId = roleId;
    let roleName = '';
    let customPerms: string[] | undefined;
    let restrictedPerms: string[] | undefined;

    if (roleId.startsWith('custom-')) {
      const setting = await prisma.platformSetting.findUnique({
        where: { key: 'rbac.custom_roles' },
      });
      const customRoles = Array.isArray(setting?.value)
        ? (setting!.value as Array<{ id: string; name: string; permissions: string[] }>)
        : [];
      const found = customRoles.find((cr) => cr.id === roleId);
      if (!found) {
        return res.status(404).json({ success: false, message: 'Custom role not found' });
      }
      const adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } });
      if (!adminRole) {
        return res.status(404).json({ success: false, message: 'Base ADMIN role not found' });
      }
      targetRoleId = adminRole.id;
      roleName = found.name;
      customPerms = found.permissions;
      restrictedPerms = adminRole.permissions.filter((p) => !found.permissions.includes(p));
    } else {
      const role = await prisma.role.findUnique({ where: { id: roleId } });
      if (!role) {
        return res.status(404).json({ success: false, message: 'Role not found' });
      }
      roleName = role.name;
    }

    const existing = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'A user with this email already exists' });
    }

    const tempPassword = `Fmt@${Math.floor(100000 + Math.random() * 900000)}`;
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const user = await prisma.user.create({
      data: {
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        passwordHash,
        role: { connect: { id: targetRoleId } },
        ...(customPerms ? { customPermissions: customPerms } : {}),
        ...(restrictedPerms ? { deniedPermissions: restrictedPerms } : {}),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
      select: { id: true, email: true, fullName: true },
    });

    const loginUrl = `${env.FRONTEND_URL || 'http://localhost:5173'}/login`;
    await emailService.send({
      to: user.email,
      subject: `${env.APP_NAME} — You have been invited as ${roleName}`,
      html: `<p>Hello ${user.fullName},</p><p>You have been invited to <strong>${env.APP_NAME}</strong> with the role <strong>${roleName}</strong>.</p><p><strong>Login URL:</strong> <a href="${loginUrl}">${loginUrl}</a><br/><strong>Email:</strong> ${user.email}<br/><strong>Temporary Password:</strong> ${tempPassword}</p><p>Please log in and change your password in Account Settings.</p>`,
      text: `Hello ${user.fullName}, you have been invited to ${env.APP_NAME} as ${roleName}. Login URL: ${loginUrl} | Email: ${user.email} | Temporary Password: ${tempPassword}`,
    });

    return sendSuccess(res, user, 'Team member invited and email sent', 201);
  }),
);

/**
 * @openapi
 * /admin/roles/{roleId}/permissions:
 *   put:
 *     tags: ["3. Admin - Roles & Permissions (ADMIN Only)"]
 *     summary: "[ADMIN Only] Assign or replace permissions for TRAINER, APPLICANT, or ADMIN role"
 *     description: Updates roles.permissions in PostgreSQL validated against the permissions master table. Accepts Permission UUIDs or permission code strings.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: roleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [permissionIds]
 *             properties:
 *               permissionIds:
 *                 type: array
 *                 items: { type: string }
 *                 example: ["trainer.dashboard.view", "trainer.profile.view", "trainer.profile.update", "trainer.skills.manage"]
 *     responses:
 *       200: { description: Updated roles list }
 *       404: { description: Role not found }
 */
rolesPermissionsRouter.put(
  '/roles/:roleId/permissions',
  validateRequest(updateRolePermissionsSchema),
  asyncHandler(rolesPermissionsController.updateRolePermissions),
);

/**
 * @openapi
 * /admin/permissions:
 *   get:
 *     tags: ["3. Admin - Roles & Permissions (ADMIN Only)"]
 *     summary: "[ADMIN Only] List master permissions from PostgreSQL permissions table"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: module
 *         schema: { type: string, enum: [admin, trainer, applicant] }
 *     responses:
 *       200: { description: List of permissions }
 */
rolesPermissionsRouter.get(
  '/permissions',
  validateRequest(listPermissionsQuerySchema),
  asyncHandler(rolesPermissionsController.listPermissions),
);

/**
 * @openapi
 * /admin/permissions:
 *   post:
 *     tags: ["3. Admin - Roles & Permissions (ADMIN Only)"]
 *     summary: "[ADMIN Only] Create a new custom permission in permissions table"
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code, module]
 *             properties:
 *               code: { type: string, example: "trainer.reports.export" }
 *               module: { type: string, example: "trainer" }
 *               description: { type: string, example: "Allow trainer to export session summaries" }
 *     responses:
 *       201: { description: Permission created }
 *       409: { description: Permission code already exists }
 */
rolesPermissionsRouter.post(
  '/permissions',
  validateRequest(createPermissionSchema),
  asyncHandler(rolesPermissionsController.createPermission),
);

rolesPermissionsRouter.patch(
  '/users/:userId/role',
  asyncHandler(async (req, res) => {
    const userId = String(req.params.userId);
    const { roleId } = req.body as { roleId: string };
    const adminId = req.user!.id;

    if (userId === adminId) {
      return res.status(400).json({ success: false, message: 'You cannot change your own role' });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    let nextRoleId = roleId;
    let nextRoleName = '';
    let customPerms: string[] = [];
    let restrictedPerms: string[] = [];

    if (roleId.startsWith('custom-')) {
      const setting = await prisma.platformSetting.findUnique({
        where: { key: 'rbac.custom_roles' },
      });
      const customRoles = Array.isArray(setting?.value)
        ? (setting!.value as Array<{ id: string; name: string; permissions: string[] }>)
        : [];
      const found = customRoles.find((cr) => cr.id === roleId);
      if (!found) {
        return res.status(404).json({ success: false, message: 'Custom role not found' });
      }
      const adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } });
      if (!adminRole) {
        return res.status(404).json({ success: false, message: 'Base ADMIN role not found' });
      }
      nextRoleId = adminRole.id;
      nextRoleName = found.name;
      customPerms = found.permissions;
      restrictedPerms = adminRole.permissions.filter((p) => !found.permissions.includes(p));
    } else {
      const role = await prisma.role.findUnique({ where: { id: roleId } });
      if (!role) {
        return res.status(404).json({ success: false, message: 'Role not found' });
      }
      nextRoleName = role.name;
    }

    const adminUser = await prisma.user.findUnique({
      where: { id: adminId },
      select: { fullName: true, email: true },
    });

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: userId },
        data: {
          role: { connect: { id: nextRoleId } },
          customPermissions: customPerms,
          deniedPermissions: restrictedPerms,
        },
        select: { id: true, email: true, fullName: true, role: { select: { code: true, name: true } } },
      });

      await tx.platformSetting.upsert({
        where: { key: 'rbac.user_custom_roles' },
        update: {},
        create: { key: 'rbac.user_custom_roles', value: {} },
      });
      const userRolesSetting = await tx.platformSetting.findUnique({
        where: { key: 'rbac.user_custom_roles' },
      });
      const userRolesMap =
        (userRolesSetting?.value as Record<string, string> | null) ?? {};
      if (roleId.startsWith('custom-')) {
        userRolesMap[userId] = nextRoleName;
      } else {
        delete userRolesMap[userId];
      }
      await tx.platformSetting.update({
        where: { key: 'rbac.user_custom_roles' },
        data: { value: userRolesMap },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: adminId,
          action: 'ROLE_REASSIGNED',
          targetEntity: 'User',
          targetId: userId,
          metadata: {
            actionType: 'Role Changed',
            adminName: adminUser?.fullName || 'Admin',
            adminEmail: adminUser?.email || '',
            targetName: targetUser.fullName,
            targetEmail: targetUser.email,
            previousRole: targetUser.role.name,
            newRole: nextRoleName,
          },
        },
      });

      return u;
    });

    return sendSuccess(res, updated, `Role updated to ${nextRoleName}`);
  }),
);

rolesPermissionsRouter.get(
  '/users/:userId/role-history',
  asyncHandler(async (req, res) => {
    const userId = String(req.params.userId);
    const logs = await prisma.adminAuditLog.findMany({
      where: { targetEntity: 'User', targetId: userId },
      include: { adminUser: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return sendSuccess(res, logs, 'User role history fetched');
  }),
);
