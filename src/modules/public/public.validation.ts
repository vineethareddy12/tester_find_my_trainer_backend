import { TrainingMode, TrainingType } from '@prisma/client';
import { z } from 'zod';
import { PUBLIC_DEFAULT_LIMIT, PUBLIC_DEFAULT_PAGE, PUBLIC_MAX_LIMIT, PUBLIC_SORT_VALUES } from './public.constants';

const optionalTrimmedString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().trim().optional(),
);

const optionalNumber = z.preprocess(
  (val) => (val === '' || val === undefined || val === null ? undefined : Number(val)),
  z.number().finite().nonnegative().optional(),
);

const optionalBoolean = z.preprocess((val) => {
  if (val === '' || val === undefined || val === null) return undefined;
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return val;
}, z.boolean().optional());

export const listPublicTrainersSchema = z.object({
  query: z.object({
    q: optionalTrimmedString,
    skillId: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().uuid().optional(),
    ),
    categoryId: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().uuid().optional(),
    ),
    applicantType: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.enum(['INDIVIDUAL', 'CORPORATE']).optional(),
    ),
    trainingMode: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.nativeEnum(TrainingMode).optional(),
    ),
    trainingType: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.nativeEnum(TrainingType).optional(),
    ),
    minExperience: optionalNumber,
    maxExperience: optionalNumber,
    city: optionalTrimmedString,
    location: optionalTrimmedString,
    language: optionalTrimmedString,
    minBatchCapacity: optionalNumber.refine((value) => value === undefined || (Number.isInteger(value) && value >= 1), 'Capacity must be a whole number of at least one'),
    minPrice: optionalNumber,
    maxPrice: optionalNumber,
    minRating: optionalNumber,
    hasApprovedDemo: optionalBoolean,
    sort: z.enum(PUBLIC_SORT_VALUES).default('relevance'),
    page: z.coerce.number().int().min(1).default(PUBLIC_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(PUBLIC_MAX_LIMIT).default(PUBLIC_DEFAULT_LIMIT),
  }),
});

export const publicTrainerParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid trainer ID'),
  }),
});

export const listPublicDemosSchema = z.object({
  query: z.object({
    skillId: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().uuid().optional(),
    ),
    categoryId: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().uuid().optional(),
    ),
    q: optionalTrimmedString,
    page: z.coerce.number().int().min(1).default(PUBLIC_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(PUBLIC_MAX_LIMIT).default(PUBLIC_DEFAULT_LIMIT),
  }),
});

export const createContactInquirySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.string().trim().email('Valid email address is required').max(180),
    phone: z.string().trim().min(6, 'Valid phone number is required').max(30),
    subject: z.string().trim().min(3, 'Subject is required').max(160),
    message: z.string().trim().min(10, 'Please include at least 10 characters in your message').max(3000),
  }),
});

export const createTrainerBookingInquirySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.string().trim().email('Valid email address is required').max(180),
    phone: z.string().trim().min(6, 'Valid phone number is required').max(30),
    trainerProfileId: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().uuid('Invalid trainer ID').optional(),
    ),
    trainerName: optionalTrimmedString,
    skillName: optionalTrimmedString,
    offeringTitle: optionalTrimmedString,
    preferredMode: optionalTrimmedString,
    preferredDate: optionalTrimmedString,
    trainingType: z.enum(['INDIVIDUAL', 'CORPORATE']).optional(),
    learnersCount: z.number().int().min(1).max(500).optional(),
    message: optionalTrimmedString,
  }).refine(value => value.trainingType === 'CORPORATE' ? (value.learnersCount ?? 0) >= 2 : (value.learnersCount ?? 1) === 1, { path: ['learnersCount'], message: 'Use one learner for Individual and at least two for Team' }),
});
