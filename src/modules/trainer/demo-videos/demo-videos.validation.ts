import { z } from 'zod';

export const createDemoVideoSchema = z.object({
  body: z.object({
    trainerSkillId: z.string().uuid('Valid trainer skill is required'),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(1500).optional().nullable(),
  }).strict(),
});

export const updateDemoVideoSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().max(1500).optional().nullable(),
  }).strict(),
});

export const demoIdSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const demoCompleteSchema = demoIdSchema.extend({
  body: z.object({ uploadId: z.string().uuid() }),
});
