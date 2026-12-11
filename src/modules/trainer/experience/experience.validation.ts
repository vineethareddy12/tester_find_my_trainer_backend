import { z } from 'zod';

export const createExperienceSchema = z.object({
  body: z.object({
    organization: z.string().trim().min(2).max(160),
    roleTitle: z.string().trim().min(2).max(120),
    startDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    endDate: z
      .string()
      .datetime()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .optional()
      .nullable(),
    isCurrent: z.boolean().default(false),
    description: z.string().trim().max(1500).optional().nullable(),
  }),
});

export const updateExperienceSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: createExperienceSchema.shape.body.partial(),
});

export const experienceIdSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});
