import { ReviewModerationStatus } from '@prisma/client';

export type ReviewModerationAction = 'APPROVE' | 'REJECT' | 'HIDE' | 'DISMISS_REPORT';

export interface CreateReviewInput {
  bookingId: string;
  rating: number;
  title?: string;
  comment?: string;
}

export interface ReportReviewInput {
  reason: string;
}

export interface ModerateReviewInput {
  action: ReviewModerationAction;
  moderationNotes?: string;
}

export interface ListAdminReviewsFilter {
  page: number;
  limit: number;
  tab?: 'ALL' | 'PENDING' | 'REPORTED' | 'APPROVED' | 'HIDDEN';
  status?: ReviewModerationStatus;
}
