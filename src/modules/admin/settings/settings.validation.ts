import { RoleCode, UserStatus } from '@prisma/client';
import { z } from 'zod';

export const listAdminUsersSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(10),
    search: z.string().trim().optional(),
    role: z.nativeEnum(RoleCode).optional(),
    status: z.nativeEnum(UserStatus).optional(),
  }),
});

export const updateUserStatusSchema = z.object({
  params: z.object({
    userId: z.string().uuid('Invalid user ID'),
  }),
  body: z.object({
    status: z.enum([UserStatus.ACTIVE, UserStatus.SUSPENDED, UserStatus.INACTIVE]),
  }),
});

export const updateUserPermissionsSchema = z.object({
  params: z.object({
    userId: z.string().uuid('Invalid user ID'),
  }),
  body: z.object({
    permissions: z.array(z.string().trim().min(3)),
  }),
});

export const upsertPlatformSettingSchema = z.object({
  params: z.object({
    key: z.string().trim().min(2).max(120),
  }),
  body: z.object({
    value: z.record(z.unknown()),
    description: z.string().trim().max(300).optional(),
  }),
});
