import { DayOfWeek, SlotStatus, TrainingMode } from '@prisma/client';
import { z } from 'zod';
import { isValidIanaTimeZone, parseTimeToMinutes } from '../../common/utils/timezone.utils';
import { AVAILABILITY_CONSTANTS } from './availability.constants';

const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:mm 24-hour format');

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const createAvailabilityRuleSchema = z.object({
  body: z
    .object({
      trainerSkillId: z.string().uuid('Select a valid trainer skill'),
      trainingOfferingId: z.string().uuid().nullable().optional(),
      trainingMode: z.nativeEnum(TrainingMode),
      daysOfWeek: z.array(z.nativeEnum(DayOfWeek)).min(1, 'Select at least one day of the week').max(7),
      startTime: timeStringSchema,
      endTime: timeStringSchema,
      timeZone: z.string().trim().refine(isValidIanaTimeZone, 'Invalid IANA time zone'),
      sessionDurationMinutes: z
        .number()
        .int()
        .min(AVAILABILITY_CONSTANTS.MIN_SESSION_MINUTES)
        .max(AVAILABILITY_CONSTANTS.MAX_SESSION_MINUTES),
      capacity: z.number().int().min(1).max(500).optional(),
      effectiveStartDate: dateStringSchema,
      effectiveEndDate: dateStringSchema,
      notes: z.string().trim().max(500).nullable().optional(),
    })
    .refine((d) => parseTimeToMinutes(d.endTime) > parseTimeToMinutes(d.startTime), {
      message: 'End time must be after start time',
      path: ['endTime'],
    })
    .refine(
      (d) => parseTimeToMinutes(d.endTime) - parseTimeToMinutes(d.startTime) >= d.sessionDurationMinutes,
      {
        message: 'Time window must be at least as long as one session duration',
        path: ['sessionDurationMinutes'],
      },
    )
    .refine((d) => d.effectiveEndDate >= d.effectiveStartDate, {
      message: 'Effective end date must be on or after start date',
      path: ['effectiveEndDate'],
    }),
});

export const createAvailabilityBatchSchema = z.object({
  body: z
    .object({
      trainerSkillId: z.string().uuid('Select a valid trainer skill'),
      trainingOfferingId: z.string().uuid().nullable().optional(),
      trainingMode: z.nativeEnum(TrainingMode),
      timeZone: z.string().trim().refine(isValidIanaTimeZone, 'Invalid IANA time zone'),
      sessionDurationMinutes: z
        .number()
        .int()
        .min(AVAILABILITY_CONSTANTS.MIN_SESSION_MINUTES)
        .max(AVAILABILITY_CONSTANTS.MAX_SESSION_MINUTES),
      capacity: z.number().int().min(1).max(500).optional(),
      effectiveStartDate: dateStringSchema,
      effectiveEndDate: dateStringSchema,
      notes: z.string().trim().max(500).nullable().optional(),
      schedules: z
        .array(
          z
            .object({
              daysOfWeek: z
                .array(z.nativeEnum(DayOfWeek))
                .min(1, 'Select at least one day of the week')
                .max(7),
              startTime: timeStringSchema,
              endTime: timeStringSchema,
            })
            .refine((d) => parseTimeToMinutes(d.endTime) > parseTimeToMinutes(d.startTime), {
              message: 'End time must be after start time',
              path: ['endTime'],
            }),
        )
        .min(1, 'Add at least one day/time schedule window')
        .max(14),
    })
    .refine((d) => d.effectiveEndDate >= d.effectiveStartDate, {
      message: 'Effective end date must be on or after start date',
      path: ['effectiveEndDate'],
    })
    .refine(
      (d) =>
        d.schedules.every(
          (w) => parseTimeToMinutes(w.endTime) - parseTimeToMinutes(w.startTime) >= d.sessionDurationMinutes,
        ),
      {
        message: 'Every time window must be at least as long as one session duration',
        path: ['schedules'],
      },
    ),
});

export const updateAvailabilityRuleSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    trainingOfferingId: z.string().uuid().nullable().optional(),
    trainingMode: z.nativeEnum(TrainingMode).optional(),
    daysOfWeek: z.array(z.nativeEnum(DayOfWeek)).min(1).max(7).optional(),
    startTime: timeStringSchema.optional(),
    endTime: timeStringSchema.optional(),
    timeZone: z.string().trim().refine(isValidIanaTimeZone, 'Invalid IANA time zone').optional(),
    sessionDurationMinutes: z
      .number()
      .int()
      .min(AVAILABILITY_CONSTANTS.MIN_SESSION_MINUTES)
      .max(AVAILABILITY_CONSTANTS.MAX_SESSION_MINUTES)
      .optional(),
    capacity: z.number().int().min(1).max(500).optional(),
    effectiveStartDate: dateStringSchema.optional(),
    effectiveEndDate: dateStringSchema.optional(),
    isActive: z.boolean().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  }),
});

export const availabilityIdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const createBlockedDateSchema = z.object({
  body: z
    .object({
      startDate: dateStringSchema,
      endDate: dateStringSchema,
      allDay: z.boolean().default(true),
      startTime: timeStringSchema.nullable().optional(),
      endTime: timeStringSchema.nullable().optional(),
      reason: z.string().trim().max(300).nullable().optional(),
    })
    .refine((d) => d.endDate >= d.startDate, {
      message: 'End date must be on or after start date',
      path: ['endDate'],
    })
    .refine(
      (d) => {
        if (d.allDay) return true;
        if (!d.startTime || !d.endTime) return false;
        return parseTimeToMinutes(d.endTime) > parseTimeToMinutes(d.startTime);
      },
      {
        message: 'Partial-day block requires valid startTime and endTime with endTime > startTime',
        path: ['endTime'],
      },
    ),
});

export const listSlotsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    trainerProfileId: z.string().uuid().optional(),
    trainerSkillId: z.string().uuid().optional(),
    skillId: z.string().uuid().optional(),
    trainingMode: z.nativeEnum(TrainingMode).optional(),
    fromDate: dateStringSchema.optional(),
    toDate: dateStringSchema.optional(),
    fromTime: timeStringSchema.optional(),
    toTime: timeStringSchema.optional(),
    status: z.nativeEnum(SlotStatus).optional(),
    search: z.string().trim().optional(),
  }),
});

export const adminListRulesQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    trainerProfileId: z.string().uuid().optional(),
    skillId: z.string().uuid().optional(),
    trainingMode: z.nativeEnum(TrainingMode).optional(),
    fromDate: dateStringSchema.optional(),
    toDate: dateStringSchema.optional(),
    fromTime: timeStringSchema.optional(),
    toTime: timeStringSchema.optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    search: z.string().trim().optional(),
  }),
});

export const adminListConflictsQuerySchema = z.object({
  query: z.object({
    trainerProfileId: z.string().uuid().optional(),
    skillId: z.string().uuid().optional(),
    trainingMode: z.nativeEnum(TrainingMode).optional(),
    fromDate: dateStringSchema.optional(),
    toDate: dateStringSchema.optional(),
    fromTime: timeStringSchema.optional(),
    toTime: timeStringSchema.optional(),
    search: z.string().trim().optional(),
  }),
});

export const adminListBlockedQuerySchema = z.object({
  query: z.object({
    trainerProfileId: z.string().uuid().optional(),
    fromDate: dateStringSchema.optional(),
    toDate: dateStringSchema.optional(),
    search: z.string().trim().optional(),
  }),
});

export const adminToggleRuleStatusSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    isActive: z.boolean(),
    notes: z.string().trim().max(500).nullable().optional(),
  }),
});
