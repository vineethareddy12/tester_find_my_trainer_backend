import {
  CorporateDeliveryMode,
  CorporateRequestStatus,
  CorporateShortlistStatus,
} from '@prisma/client';
import { z } from 'zod';
import { isValidIanaTimeZone } from '../../common/utils/timezone.utils';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const createCorporateRequestSchema = z.object({
  body: z
    .object({
      companyName: z.string().trim().min(2, 'Company name is required').max(180),
      contactPersonName: z.string().trim().min(2, 'Contact person name is required').max(120),
      contactEmail: z.string().trim().email('Valid corporate contact email is required').max(180),
      contactPhone: z.string().trim().min(7, 'Valid contact phone is required').max(32),
      billingAddress: z.string().trim().max(500).optional(),
      gstOrTaxId: z.string().trim().max(60).optional(),
      technologyScope: z.string().trim().min(2, 'Technology & skill scope is required').max(255),
      trainingObjectives: z.string().trim().max(3000).optional(),
      participantCount: z.coerce.number().int().min(1).max(2000),
      deliveryMode: z.nativeEnum(CorporateDeliveryMode),
      preferredStartDate: z.string().regex(dateRegex, 'preferredStartDate must be YYYY-MM-DD'),
      preferredEndDate: z.string().regex(dateRegex, 'preferredEndDate must be YYYY-MM-DD').optional(),
      preferredStartTime: z.string().regex(timeRegex, 'preferredStartTime must be HH:MM').default('09:00'),
      preferredEndTime: z.string().regex(timeRegex, 'preferredEndTime must be HH:MM').default('17:00'),
      applicantTimezone: z
        .string()
        .trim()
        .default('Asia/Kolkata')
        .refine(isValidIanaTimeZone, 'Invalid IANA timezone'),
      durationHours: z.coerce.number().int().min(1).max(1000).optional(),
      durationDays: z.coerce.number().int().min(1).max(365).optional(),
      locationCity: z.string().trim().max(120).optional(),
      locationVenue: z.string().trim().max(200).optional(),
    })
    .superRefine((val, ctx) => {
      if (val.preferredEndDate && val.preferredEndDate < val.preferredStartDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preferredEndDate'],
          message: 'preferredEndDate cannot be earlier than preferredStartDate',
        });
      }
      if (val.preferredEndTime <= val.preferredStartTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preferredEndTime'],
          message: 'preferredEndTime must be after preferredStartTime',
        });
      }
    }),
});

export const listCorporateRequestsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.nativeEnum(CorporateRequestStatus).optional(),
    search: z.string().trim().max(120).optional(),
  }),
});

export const corporateIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid corporate request ID'),
  }),
});

export const quotationDecisionSchema = z.object({
  params: z.object({
    quoteId: z.string().uuid('Invalid quotation ID'),
  }),
  body: z.object({
    decision: z.enum(['ACCEPT', 'DECLINE']),
    remarks: z.string().trim().max(1000).optional(),
  }),
});

export const shortlistTrainersSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid corporate request ID'),
  }),
  body: z.object({
    trainerProfileIds: z.array(z.string().uuid()).min(1, 'Select at least one verified trainer').max(20),
    inquiryNotes: z.string().trim().max(1500).optional(),
  }),
});

export const trainerInquiriesQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.nativeEnum(CorporateShortlistStatus).optional(),
  }),
});

export const trainerCorporateResponseSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid corporate inquiry ID'),
  }),
  body: z.object({
    available: z.boolean(),
    trainerProposedFee: z.coerce.number().int().min(0).max(100_000_000).optional(),
    currency: z.string().trim().min(3).max(8).optional(),
    responseNote: z.string().trim().max(1500).optional(),
  }),
});

export const createQuotationSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid corporate request ID'),
  }),
  body: z.object({
    title: z.string().trim().min(3, 'Quotation title is required').max(180),
    lineItems: z
      .array(
        z.object({
          label: z.string().trim().min(2, 'Line item label is required').max(140),
          description: z.string().trim().max(400).optional(),
          quantity: z.coerce.number().int().min(1).max(10000),
          unitPrice: z.coerce.number().int().min(0).max(100_000_000),
        }),
      )
      .min(1, 'At least one quotation line item is required')
      .max(25),
    taxAmount: z.coerce.number().int().min(0).max(100_000_000).default(0),
    currency: z.string().trim().min(3).max(8).default('INR'),
    validUntil: z.string().regex(dateRegex, 'validUntil must be YYYY-MM-DD'),
    termsAndConditions: z.string().trim().max(3000).optional(),
  }),
});

export const finalizeCorporateBookingSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid corporate request ID'),
  }),
  body: z.object({
    trainerProfileId: z.string().uuid('Valid shortlisted trainerProfileId is required'),
    trainerSkillId: z.string().uuid().optional(),
    confirmedStartDate: z.string().regex(dateRegex).optional(),
    confirmedStartTime: z.string().regex(timeRegex).optional(),
    confirmedEndTime: z.string().regex(timeRegex).optional(),
    meetingLinkOrVenue: z.string().trim().max(300).optional(),
    trainerPayoutFee: z.coerce.number().int().min(0).max(100_000_000).optional(),
    trainerPayoutCurrency: z.string().trim().min(3).max(8).optional(),
    adminNotes: z.string().trim().max(1500).optional(),
  }),
});
