import { NextFunction, Request, Response } from 'express';
import { RoleCode } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../common/errors';

export function authorizePermissions(...requiredPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }

    const hasAll = requiredPermissions.every((perm) => req.user!.permissions.includes(perm));
    if (!hasAll) {
      next(new ForbiddenError(`Missing required permission(s): ${requiredPermissions.join(', ')}`));
      return;
    }

    next();
  };
}

export function authorizeRoles(...allowedRoles: RoleCode[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }

    const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      next(new ForbiddenError('Your role does not have access to this resource'));
      return;
    }

    next();
  };
}
