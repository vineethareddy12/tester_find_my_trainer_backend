import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../common/responses';
import { REVIEWS_DEFAULT_LIMIT, REVIEWS_DEFAULT_PAGE } from './reviews.constants';
import { reviewsService } from './reviews.service';

export const reviewsController = {
  listEligibleBookings: asyncHandler(async (req: Request, res: Response) => {
    const items = await reviewsService.listEligibleBookings(req.user!.id);
    sendSuccess(res, items, 'Eligible completed bookings loaded');
  }),

  listMyReviews: asyncHandler(async (req: Request, res: Response) => {
    const items = await reviewsService.listMyReviews(req.user!.id);
    sendSuccess(res, items, 'Your submitted reviews loaded');
  }),

  submitReview: asyncHandler(async (req: Request, res: Response) => {
    const data = await reviewsService.submitReview(req.user!.id, req.body);
    sendSuccess(res, data, 'Review submitted for moderation', 201);
  }),

  reportReview: asyncHandler(async (req: Request, res: Response) => {
    const data = await reviewsService.reportReview(String(req.params.id), req.body.reason);
    sendSuccess(res, data, 'Review reported for Admin inspection');
  }),

  adminListReviews: asyncHandler(async (req: Request, res: Response) => {
    const page = Number(req.query.page) || REVIEWS_DEFAULT_PAGE;
    const limit = Number(req.query.limit) || REVIEWS_DEFAULT_LIMIT;
    const tab = (req.query.tab as 'ALL' | 'PENDING' | 'REPORTED' | 'APPROVED' | 'HIDDEN') || 'ALL';

    const { items, total } = await reviewsService.adminListReviews({ page, limit, tab });
    sendSuccess(res, items, 'Reviews loaded', 200, buildPaginationMeta(page, limit, total));
  }),

  adminModerateReview: asyncHandler(async (req: Request, res: Response) => {
    const data = await reviewsService.adminModerateReview(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    sendSuccess(res, data, 'Review moderation updated');
  }),
};
