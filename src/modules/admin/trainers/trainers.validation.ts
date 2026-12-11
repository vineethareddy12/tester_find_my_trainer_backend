import { ApprovalStatus, TrainerAccountStatus } from '@prisma/client';
import { z } from 'zod';

export const listAdminTrainersSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(10),
    search: z.string().trim().optional(),
    accountStatus: z.nativeEnum(TrainerAccountStatus).optional(),
    profileApprovalStatus: z.nativeEnum(ApprovalStatus).optional(),
    isPublished: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  }),
});

export const trainerIdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const accountDecisionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      decision: z.enum([
        TrainerAccountStatus.APPROVED,
        TrainerAccountStatus.REJECTED,
        TrainerAccountStatus.MORE_INFO_REQUIRED,
      ]),
      notes: z.string().trim().max(1000).optional(),
    })
    .refine(
      (b) =>
        b.decision === TrainerAccountStatus.APPROVED ||
        Boolean(b.notes && b.notes.trim().length >= 5),
      {
        message: 'A reason/note (at least 5 characters) is required when rejecting or requesting more info',
        path: ['notes'],
      },
    ),
});

const profileReviewFields = ['CONTACT', 'HEADLINE', 'EXPERTISE', 'EXPERIENCE', 'CITY', 'BIO',
  'SKILLS', 'DOCUMENTS', 'CERTIFICATIONS', 'DELIVERY', 'OTHER'] as const;

export const profileDecisionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      decision: z.enum([ApprovalStatus.APPROVED, ApprovalStatus.REJECTED]),
      notes: z.string().trim().max(1000).optional(),
      fields: z.array(z.enum(profileReviewFields)).max(profileReviewFields.length).optional(),
    })
    .refine(
      (b) =>
        b.decision === ApprovalStatus.APPROVED ||
        Boolean(b.notes && b.notes.trim().length >= 5),
      {
        message: 'Rejection notes (at least 5 characters) are required',
        path: ['notes'],
      },
    ),
});

export const scheduleInterviewSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    interviewerName: z.string().trim().min(2, 'Interviewer name is required').max(120),
    interviewScheduledAt: z.string().trim().datetime({ offset: true, message: 'Enter an interview date and time with a timezone.' }),
    interviewNotes: z.string().trim().max(1000).optional(),
  }),
});

export const completeInterviewSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    result: z.enum(['PASSED', 'FAILED', 'ON_HOLD']),
    interviewNotes: z.string().trim().max(1000).optional(),
  }).refine((body) => body.result === 'PASSED' || (body.interviewNotes?.length ?? 0) >= 5, { path: ['interviewNotes'], message: 'Enter a reason of at least 5 characters for Failed or On Hold.' }),
});

export const markReadySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    notes: z.string().trim().max(1000).optional(),
  }),
});

export const publishTrainerSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    isPublished: z.boolean(),
  }),
});

export const suspendTrainerSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    suspend: z.boolean(),
    notes: z.string().trim().max(500).optional(),
  }),
});

export const reviewDemoSchema = z.object({
  params: z.object({ demoId: z.string().uuid() }),
  body: z
    .object({
      decision: z.enum([ApprovalStatus.APPROVED, ApprovalStatus.REJECTED]),
      versionId: z.string().uuid().optional(),
      notes: z.string().trim().max(1000).optional(),
    })
    .refine(
      (b) =>
        b.decision === ApprovalStatus.APPROVED ||
        Boolean(b.notes && b.notes.trim().length >= 5),
      {
        message: 'Rejection reason (at least 5 characters) is required',
        path: ['notes'],
      },
    ),
});
