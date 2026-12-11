import { BookingMessageChannel, BookingStatus, TrainingMode, TrainingType } from '@prisma/client';
import { z } from 'zod';
import {
  ADMIN_BOOKING_QUEUE_KEYS,
  BOOKINGS_DEFAULT_LIMIT,
  BOOKINGS_DEFAULT_PAGE,
  BOOKINGS_MAX_LIMIT,
} from './bookings.constants';

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmed = (max = 1500) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().max(max).optional(),
  );

export const bookingIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid booking ID'),
  }),
});

export const createBookingRequestSchema = z.object({
  body: z
    .object({
      trainerId: z.string().uuid('Invalid trainer ID'),
      trainerSkillId: z.string().uuid('Invalid trainer skill ID'),
      trainingOfferingId: z.preprocess(
        (v) => (v === '' ? undefined : v),
        z.string().uuid().optional(),
      ),
      availabilitySlotId: z.preprocess(
        (v) => (v === '' ? undefined : v),
        z.string().uuid().optional(),
      ),
      trainingMode: z.nativeEnum(TrainingMode),
      trainingType: z.nativeEnum(TrainingType),
      learnersCount: z.coerce.number().int().min(1).max(500).default(1),
      preferredDate: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD').optional(),
      preferredStartTime: z.string().regex(hhmmRegex, 'Start time must be HH:mm').optional(),
      preferredEndTime: z.string().regex(hhmmRegex, 'End time must be HH:mm').optional(),
      timeZone: z.string().trim().min(2).default('Asia/Kolkata'),
      learningGoals: optionalTrimmed(1500),
      applicantNotes: optionalTrimmed(1500),
    })
    .refine((d) => {
      const all = Boolean(d.preferredDate && d.preferredStartTime && d.preferredEndTime);
      const any = Boolean(d.preferredDate || d.preferredStartTime || d.preferredEndTime || d.availabilitySlotId);
      return !any || all;
    }, { message: 'Either omit timing or provide the complete date and time window', path: ['preferredDate'] })
    .refine((d) => !d.preferredStartTime || !d.preferredEndTime || d.preferredStartTime < d.preferredEndTime, {
      message: 'End time must be after start time',
      path: ['preferredEndTime'],
    }),
});

export const listApplicantBookingsSchema = z.object({
  query: z.object({
    status: z.preprocess(
      (v) => (v === '' || v === 'ALL' ? undefined : v),
      z.union([z.literal('IN_PROGRESS'), z.nativeEnum(BookingStatus)]).optional(),
    ),
    page: z.coerce.number().int().min(1).default(BOOKINGS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(BOOKINGS_MAX_LIMIT).default(BOOKINGS_DEFAULT_LIMIT),
  }),
});

export const cancelBookingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    reason: z.string().trim().min(3, 'Please provide a cancellation reason').max(500),
  }),
});

export const replacementDecisionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    approved: z.boolean(),
    remarks: optionalTrimmed(500),
  }),
});

export const rescheduleRequestSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      preferredDate: z.string().regex(dateRegex),
      preferredStartTime: z.string().regex(hhmmRegex),
      preferredEndTime: z.string().regex(hhmmRegex),
      reason: z.string().trim().min(3, 'Please provide a reason for rescheduling').max(500),
    })
    .refine((d) => d.preferredStartTime < d.preferredEndTime, {
      message: 'End time must be after start time',
      path: ['preferredEndTime'],
    }),
});

export const adminListBookingsSchema = z.object({
  query: z.object({
    queue: z.enum(ADMIN_BOOKING_QUEUE_KEYS).default('ALL'),
    status: z.preprocess((v) => (v === '' || v === 'ALL' ? undefined : v), z.nativeEnum(BookingStatus).optional()),
    search: optionalTrimmed(120),
    trainerId: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()),
    page: z.coerce.number().int().min(1).default(BOOKINGS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(BOOKINGS_MAX_LIMIT).default(BOOKINGS_DEFAULT_LIMIT),
  }),
});

export const adminReviewBookingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    adminNotes: optionalTrimmed(1000),
  }),
});

export const adminAssignBookingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    trainerId: z.string().uuid().optional(),
    notes: optionalTrimmed(1000),
  }),
});

export const adminReassignBookingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    trainerId: z.string().uuid('Select an alternative trainer'),
    requiresApplicantApproval: z.boolean().default(false),
    notes: z.string().trim().min(3, 'Please include reason/notes for reassignment').max(1000),
  }),
});

export const adminSuggestTimingsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    suggestedSlots: z
      .array(
        z.object({
          date: z.string().regex(dateRegex),
          startTime: z.string().regex(hhmmRegex),
          endTime: z.string().regex(hhmmRegex),
        }),
      )
      .min(1, 'Provide at least one alternative slot'),
    notes: optionalTrimmed(1000),
  }),
});

export const adminConfirmBookingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      confirmedDate: z.string().regex(dateRegex).optional(),
      confirmedStartTime: z.string().regex(hhmmRegex).optional(),
      confirmedEndTime: z.string().regex(hhmmRegex).optional(),
      availabilitySlotId: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()),
      meetingLinkOrVenue: optionalTrimmed(500),
      finalFee: z.coerce.number().min(0, 'Session fee cannot be negative').optional(),
      currency: z.preprocess(
        (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
        z.string().trim().min(3).max(5).optional(),
      ),
      trainerPayoutFee: z.coerce.number().min(0, 'Trainer payout cannot be negative').optional(),
      trainerPayoutCurrency: z.preprocess(
        (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
        z.string().trim().min(3).max(5).optional(),
      ),
      adminNotes: optionalTrimmed(1000),
    })
    .refine(
      (d) => !d.confirmedStartTime || !d.confirmedEndTime || d.confirmedStartTime < d.confirmedEndTime,
      { message: 'End time must be after start time', path: ['confirmedEndTime'] },
    ),
});

export const adminUpdatePricingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    finalFee: z.number().finite().min(0, 'Session fee cannot be negative').max(99999999.99)
      .refine((fee) => Number(fee.toFixed(2)) === fee, 'Use at most two decimal places'),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default('INR'),
    trainerPayoutFee: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number().min(0, 'Trainer payout cannot be negative').optional(),
    ),
    trainerPayoutCurrency: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().trim().min(3).max(5).optional(),
    ),
    notes: optionalTrimmed(500),
  }),
});

export const sendBookingMessageSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    body: z.string().trim().min(1, 'Message cannot be empty').max(2000),
  }),
});

export const adminSendBookingMessageSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    channel: z.nativeEnum(BookingMessageChannel),
    body: z.string().trim().min(1, 'Message cannot be empty').max(2000),
  }),
});

export const adminRelayBookingMessageSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    sourceMessageId: z.string().uuid().optional(),
    targetChannel: z.nativeEnum(BookingMessageChannel),
    body: z.string().trim().min(1, 'Relay message cannot be empty').max(2000),
  }),
});

export const adminRescheduleDecisionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    approved: z.boolean(),
    meetingLinkOrVenue: optionalTrimmed(500),
    reason: optionalTrimmed(500),
  }),
});

export const trainerListBookingsSchema = z.object({
  query: z.object({
    tab: z
      .enum(['NEW_ASSIGNED', 'AWAITING_RESPONSE', 'ACCEPTED', 'REJECTED', 'ALTERNATIVE_TIMING', 'ALL'])
      .default('ALL'),
    page: z.coerce.number().int().min(1).default(BOOKINGS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(BOOKINGS_MAX_LIMIT).default(BOOKINGS_DEFAULT_LIMIT),
  }),
});

export const trainerListSessionsSchema = z.object({
  query: z.object({
    tab: z.enum(['UPCOMING_CONFIRMED', 'COMPLETED', 'CANCELLED', 'ALL']).default('UPCOMING_CONFIRMED'),
    page: z.coerce.number().int().min(1).default(BOOKINGS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(BOOKINGS_MAX_LIMIT).default(BOOKINGS_DEFAULT_LIMIT),
  }),
});

export const trainerRespondBookingSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      decision: z.enum(['ACCEPT', 'REJECT', 'SUGGEST_ALTERNATIVE_TIMING']),
      reason: optionalTrimmed(1000),
      remarksForAdmin: optionalTrimmed(1000),
      suggestedSlots: z
        .array(
          z.object({
            date: z.string().regex(dateRegex),
            startTime: z.string().regex(hhmmRegex),
            endTime: z.string().regex(hhmmRegex),
          }),
        )
        .optional(),
    })
    .refine((d) => d.decision !== 'REJECT' || (d.reason && d.reason.length >= 3), {
      message: 'Rejection reason is required when declining an assignment',
      path: ['reason'],
    })
    .refine(
      (d) => d.decision !== 'SUGGEST_ALTERNATIVE_TIMING' || (d.suggestedSlots && d.suggestedSlots.length > 0),
      {
        message: 'At least one suggested slot is required when suggesting alternative timing',
        path: ['suggestedSlots'],
      },
    ),
});
