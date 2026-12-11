import { z } from 'zod';

export const createCertificationSchema = z.object({
  body: z.object({
    title: z.string().trim().min(2).max(160),
    issuingBody: z.string().trim().min(2).max(160),
    issueDate: z
      .string()
      .datetime()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .optional()
      .nullable(),
    expiryDate: z
      .string()
      .datetime()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .optional()
      .nullable(),
    credentialId: z.string().trim().max(120).optional().nullable(),
    uploadId: z.string().uuid().optional().nullable(),
  }),
});

export const updateCertificationSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: createCertificationSchema.shape.body.partial(),
});

export const certificationIdSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});
