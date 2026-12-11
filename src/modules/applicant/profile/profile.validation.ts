import { ApplicantType, TrainingMode, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { APPLICANTS_DEFAULT_LIMIT, APPLICANTS_DEFAULT_PAGE, APPLICANTS_MAX_LIMIT } from './profile.constants';

const optionalNullableString = (max: number) =>
  z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().max(max).nullable().optional(),
  );

export const updateMyApplicantProfileSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120).optional(),
    phone: optionalNullableString(30),
    applicantType: z.nativeEnum(ApplicantType).optional(),
    city: optionalNullableString(100),
    state: optionalNullableString(100),
    country: optionalNullableString(100),
    organizationName: optionalNullableString(160),
    educationOrRole: optionalNullableString(160),
    preferredMode: z.preprocess(
      (v) => (v === '' ? null : v),
      z.nativeEnum(TrainingMode).nullable().optional(),
    ),
    bio: optionalNullableString(1500),
    learningGoals: optionalNullableString(1500),
  }),
});

export const adminListApplicantsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(APPLICANTS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(APPLICANTS_MAX_LIMIT).default(APPLICANTS_DEFAULT_LIMIT),
    search: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().optional()),
    applicantType: z.preprocess(
      (v) => (v === '' || v === 'ALL' ? undefined : v),
      z.nativeEnum(ApplicantType).optional(),
    ),
    status: z.preprocess(
      (v) => (v === '' || v === 'ALL' ? undefined : v),
      z.nativeEnum(UserStatus).optional(),
    ),
  }),
});

export const adminApplicantIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid applicant ID'),
  }),
});

export const adminUpdateApplicantStatusSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid applicant ID'),
  }),
  body: z.object({
    status: z.enum([UserStatus.ACTIVE, UserStatus.SUSPENDED]),
    reason: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().max(500).optional()),
  }),
});
