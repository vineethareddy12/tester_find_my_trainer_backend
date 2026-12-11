import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorizePermissions } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { reviewsController } from './reviews.controller';
import {
  createReviewSchema,
  listAdminReviewsQuerySchema,
  moderateReviewSchema,
  reportReviewSchema,
} from './reviews.validation';

export const reviewsRouter = Router();
reviewsRouter.use(authenticate);

reviewsRouter.get(
  '/eligible-bookings',
  authorizePermissions('applicant.reviews.create'),
  reviewsController.listEligibleBookings,
);

reviewsRouter.get(
  '/my',
  authorizePermissions('applicant.reviews.create'),
  reviewsController.listMyReviews,
);

reviewsRouter.post(
  '/',
  authorizePermissions('applicant.reviews.create'),
  validateRequest(createReviewSchema),
  reviewsController.submitReview,
);

reviewsRouter.post(
  '/:id/report',
  validateRequest(reportReviewSchema),
  reviewsController.reportReview,
);

export const adminReviewsRouter = Router();
adminReviewsRouter.get(
  '/reviews',
  authorizePermissions('admin.reviews.moderate'),
  validateRequest(listAdminReviewsQuerySchema),
  reviewsController.adminListReviews,
);

adminReviewsRouter.patch(
  '/reviews/:id/moderate',
  authorizePermissions('admin.reviews.moderate'),
  validateRequest(moderateReviewSchema),
  reviewsController.adminModerateReview,
);
