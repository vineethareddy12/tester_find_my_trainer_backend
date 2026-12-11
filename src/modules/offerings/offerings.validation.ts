import { TrainingMode, TrainingType } from '@prisma/client';
import { z } from 'zod';
import { isValidIanaTimeZone } from '../../common/utils/timezone.utils';
import { OFFERINGS_CONSTANTS } from './offerings.constants';

export const upsertModeSettingsSchema = z.object({
  body: z
    .object({
      onlineEnabled: z.boolean(),
      onlinePlatforms: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
      onlineTimingNotes: z.string().trim().max(500).nullable().optional(),
      primaryTimeZone: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .refine(isValidIanaTimeZone, 'Invalid IANA time zone (e.g. Asia/Kolkata, UTC)'),
      offlineEnabled: z.boolean(),
      offlineCity: z.string().trim().max(120).nullable().optional(),
      offlineCities: z.array(z.string().trim().min(1).max(120)).max(20).optional().default([]),
      preferredLocations: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
      travelAvailable: z.boolean().default(false),
      maxTravelDistanceKm: z.number().int().min(0).max(500).nullable().optional(),
    })
    .refine((d) => d.onlineEnabled || d.offlineEnabled, {
      message: 'Enable at least one training mode (Online or Offline)',
      path: ['onlineEnabled'],
    }),
});

export const createOfferingSchema = z.object({
  body: z
    .object({
      trainerSkillId: z.string().uuid('Select a valid trainer skill'),
      trainingMode: z.nativeEnum(TrainingMode),
      trainingType: z.nativeEnum(TrainingType),
      title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
      description: z.string().trim().max(2000).nullable().optional(),
      courseDurationValue: z.number().int().min(1).max(500),
      courseDurationUnit: z.enum(OFFERINGS_CONSTANTS.DURATION_UNITS),
      totalSessions: z.number().int().min(1).max(500),
      price: z.number().min(0, 'Price cannot be negative').max(10_000_000),
      currency: z.string().trim().min(3).max(5).default('INR'),
      minBatchSize: z.number().int().min(1).max(1000),
      maxBatchSize: z.number().int().min(1).max(1000),
      isActive: z.boolean().optional(),
    })
    .refine((d) => d.minBatchSize <= d.maxBatchSize, {
      message: 'Minimum batch size cannot exceed maximum batch size',
      path: ['minBatchSize'],
    }),
});

export const updateOfferingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      trainingMode: z.nativeEnum(TrainingMode).optional(),
      trainingType: z.nativeEnum(TrainingType).optional(),
      title: z.string().trim().min(3).max(140).optional(),
      description: z.string().trim().max(2000).nullable().optional(),
      courseDurationValue: z.number().int().min(1).max(500).optional(),
      courseDurationUnit: z.enum(OFFERINGS_CONSTANTS.DURATION_UNITS).optional(),
      totalSessions: z.number().int().min(1).max(500).optional(),
      price: z.number().min(0).max(10_000_000).optional(),
      currency: z.string().trim().min(3).max(5).optional(),
      minBatchSize: z.number().int().min(1).max(1000).optional(),
      maxBatchSize: z.number().int().min(1).max(1000).optional(),
      isActive: z.boolean().optional(),
    })
    .refine(
      (d) =>
        d.minBatchSize === undefined ||
        d.maxBatchSize === undefined ||
        d.minBatchSize <= d.maxBatchSize,
      {
        message: 'Minimum batch size cannot exceed maximum batch size',
        path: ['minBatchSize'],
      },
    ),
});

export const offeringIdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const toggleOfferingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ isActive: z.boolean() }),
});

export const adminListOfferingsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    search: z.string().trim().optional(),
    trainingMode: z.nativeEnum(TrainingMode).optional(),
    trainingType: z.nativeEnum(TrainingType).optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    trainerProfileId: z.string().uuid().optional(),
  }),
});

export const adminComplianceToggleSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    isActive: z.boolean(),
    complianceNotes: z.string().trim().max(500).nullable().optional(),
  }),
});

export const adminOfferingPricingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    adminDisplayPrice: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().finite().nonnegative().nullable(),
    ),
    currency: z.string().trim().min(3).max(5).optional(),
  }),
});

export const updateTrainingConfigSchema = z.object({
  body: z.object({
    supportedModes: z.array(z.string().trim().min(1).max(60)),
    defaultPlatforms: z.array(z.string().trim().min(1).max(60)),
    defaultTimeZone: z.string().trim().refine(isValidIanaTimeZone, 'Invalid IANA timezone'),
    supportedCurrencies: z.array(z.string().trim().min(2).max(10)),
    minOfferingPrice: z.number().min(0).max(1_000_000),
    batchPresets: z.record(
      z.string().trim().min(1).max(60),
      z.object({
        label: z.string().trim().max(80).optional(),
        min: z.number().int().min(1),
        max: z.number().int().min(1),
        editable: z.boolean(),
      }),
    ),
    pricingNote: z.string().trim().max(500),
  }),
});
