import { Request, Response } from 'express';
import { sendSuccess } from '../../../common/responses';
import { rolesPermissionsService } from './roles-permissions.service';

export const rolesPermissionsController = {
  async listRoles(_req: Request, res: Response) {
    const roles = await rolesPermissionsService.listRoles();
    return sendSuccess(res, roles, 'Roles fetched');
  },

  async listPermissions(req: Request, res: Response) {
    const moduleFilter = typeof req.query.module === 'string' ? req.query.module : undefined;
    const permissions = await rolesPermissionsService.listPermissions(moduleFilter);
    return sendSuccess(res, permissions, 'Permissions fetched');
  },

  async createPermission(req: Request, res: Response) {
    const created = await rolesPermissionsService.createPermission(req.body, req.user!.id);
    return sendSuccess(res, created, 'Permission created', 201);
  },

  async updateRolePermissions(req: Request, res: Response) {
    const roles = await rolesPermissionsService.updateRolePermissions(
      String(req.params.roleId),
      req.body.permissionIds,
      req.user!.id,
    );
    return sendSuccess(res, roles, 'Role permissions updated');
  },
};
