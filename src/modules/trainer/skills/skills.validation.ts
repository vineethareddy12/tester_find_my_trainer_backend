import { ProficiencyLevel } from '@prisma/client';
import { z } from 'zod';

export const addTrainerSkillSchema = z.object({
  body: z.object({
    skillId: z.string().uuid('Valid skill is required'),
    proficiencyLevel: z.nativeEnum(ProficiencyLevel),
    yearsExperience: z.coerce.number().min(0).max(60),
    description: z.string().trim().max(1000).optional().nullable(),
  }),
});

export const updateTrainerSkillSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    proficiencyLevel: z.nativeEnum(ProficiencyLevel).optional(),
    yearsExperience: z.coerce.number().min(0).max(60).optional(),
    description: z.string().trim().max(1000).optional().nullable(),
  }),
});

export const trainerSkillIdSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});
