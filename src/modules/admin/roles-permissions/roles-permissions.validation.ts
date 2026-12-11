import { z } from 'zod';

export const listPermissionsQuerySchema = z.object({
  query: z.object({
    module: z.string().trim().optional(),
  }),
});

export const createPermissionSchema = z.object({
  body: z.object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(80)
      .regex(/^[a-z0-9_.-]+$/i, 'Permission code may only contain letters, digits, dots, underscores, or hyphens'),
    module: z.string().trim().min(2).max(40),
    description: z.string().trim().max(240).optional(),
  }),
});

export const updateRolePermissionsSchema = z.object({
  params: z.object({
    roleId: z.string().uuid('Invalid role ID'),
  }),
  body: z.object({
    permissionIds: z
      .array(z.string().trim().min(3))
      .min(1, 'At least one permission ID or code is required'),
  }),
});
