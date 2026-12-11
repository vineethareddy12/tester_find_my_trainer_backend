import { z } from 'zod';
import {
  MAX_RATING,
  MIN_RATING,
  REVIEWS_DEFAULT_LIMIT,
  REVIEWS_DEFAULT_PAGE,
  REVIEWS_MAX_LIMIT,
} from './reviews.constants';

export const createReviewSchema = z.object({
  body: z.object({
    bookingId: z.string().uuid('Valid completed bookingId is required'),
    rating: z.coerce.number().int().min(MIN_RATING).max(MAX_RATING),
    title: z.string().trim().max(140).optional(),
    comment: z.string().trim().max(2000).optional(),
  }),
});

export const reviewIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid review ID'),
  }),
});

export const reportReviewSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid review ID'),
  }),
  body: z.object({
    reason: z.string().trim().min(5, 'Report reason is required').max(600),
  }),
});

export const listAdminReviewsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(REVIEWS_DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(REVIEWS_MAX_LIMIT).default(REVIEWS_DEFAULT_LIMIT),
    tab: z.enum(['ALL', 'PENDING', 'REPORTED', 'APPROVED', 'HIDDEN']).default('ALL'),
  }),
});

export const moderateReviewSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid review ID'),
  }),
  body: z.object({
    action: z.enum(['APPROVE', 'REJECT', 'HIDE', 'DISMISS_REPORT']),
    moderationNotes: z.string().trim().max(1000).optional(),
  }),
});
