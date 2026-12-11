import { z } from 'zod';
import { sendSuccess } from '../../common/responses';
import { bookingsService } from './bookings.service';
import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authenticate } from '../../middleware/authenticate';
import { authorizePermissions } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { bookingsController } from './bookings.controller';
import {
  adminAssignBookingSchema,
  adminListBookingsSchema,
  adminReassignBookingSchema,
  adminRelayBookingMessageSchema,
  adminRescheduleDecisionSchema,
  adminReviewBookingSchema,
  adminSendBookingMessageSchema,
  adminSuggestTimingsSchema,
  adminUpdatePricingSchema,
  adminConfirmBookingSchema,
  bookingIdParamSchema,
  cancelBookingSchema,
  createBookingRequestSchema,
  listApplicantBookingsSchema,
  replacementDecisionSchema,
  rescheduleRequestSchema,
  sendBookingMessageSchema,
  trainerListBookingsSchema,
  trainerListSessionsSchema,
  trainerRespondBookingSchema,
} from './bookings.validation';

export const applicantBookingsRouter = Router();
applicantBookingsRouter.use(authenticate);

applicantBookingsRouter.post(
  '/requests',
  authorizePermissions('applicant.bookings.create'),
  validateRequest(createBookingRequestSchema),
  asyncHandler(bookingsController.createRequest),
);

applicantBookingsRouter.get(
  '/my',
  authorizePermissions('applicant.bookings.view'),
  validateRequest(listApplicantBookingsSchema),
  asyncHandler(bookingsController.listMyBookings),
);

applicantBookingsRouter.get(
  '/:id',
  authorizePermissions('applicant.bookings.view'),
  validateRequest(bookingIdParamSchema),
  asyncHandler(bookingsController.getMyBookingDetail),
);

applicantBookingsRouter.post(
  '/:id/cancel',
  authorizePermissions('applicant.bookings.cancel'),
  validateRequest(cancelBookingSchema),
  asyncHandler(bookingsController.cancelMyBooking),
);

applicantBookingsRouter.post(
  '/:id/replacement-decision',
  authorizePermissions('applicant.bookings.view'),
  validateRequest(replacementDecisionSchema),
  asyncHandler(bookingsController.replacementDecision),
);

applicantBookingsRouter.post(
  '/:id/reschedule-request',
  authorizePermissions('applicant.bookings.cancel'),
  validateRequest(rescheduleRequestSchema),
  asyncHandler(bookingsController.rescheduleRequest),
);

applicantBookingsRouter.get(
  '/:id/messages',
  authorizePermissions('applicant.bookings.view'),
  validateRequest(bookingIdParamSchema),
  asyncHandler(bookingsController.listApplicantMessages),
);

applicantBookingsRouter.post(
  '/:id/messages',
  authorizePermissions('applicant.bookings.view'),
  validateRequest(sendBookingMessageSchema),
  asyncHandler(bookingsController.sendApplicantMessage),
);

applicantBookingsRouter.post(
  '/:id/schedule-proposal/decision',
  authorizePermissions('applicant.bookings.view'),
  validateRequest(z.object({ params: bookingIdParamSchema.shape.params, body: z.object({
    proposalId: z.string().uuid(), accepted: z.boolean(),
  }) })),
  asyncHandler(async (req, res) => {
    const result = await bookingsService.decideSchedule(String(req.params.id), req.user!.id, req.body.proposalId, req.body.accepted);
    return sendSuccess(res, result, 'Schedule response saved');
  }),
);

export const adminBookingsRouter = Router();

adminBookingsRouter.get(
  '/bookings',
  authorizePermissions('admin.bookings.view'),
  validateRequest(adminListBookingsSchema),
  asyncHandler(bookingsController.adminListBookings),
);

adminBookingsRouter.get(
  '/bookings/:id',
  authorizePermissions('admin.bookings.view'),
  validateRequest(bookingIdParamSchema),
  asyncHandler(bookingsController.adminGetBookingDetail),
);

const scheduleDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const scheduleTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
adminBookingsRouter.get(
  '/bookings/:id/allotment-candidates',
  authorizePermissions('admin.bookings.assign'),
  validateRequest(bookingIdParamSchema),
  asyncHandler(async (req, res) => {
    const result = await bookingsService.allotmentCandidates(String(req.params.id));
    res.set('Cache-Control', 'private, no-store');
    return sendSuccess(res, result, 'Eligible trainers fetched');
  }),
);
adminBookingsRouter.get(
  '/bookings/:id/occupied-schedule',
  authorizePermissions('admin.bookings.assign'),
  validateRequest(z.object({ params: bookingIdParamSchema.shape.params, query: z.object({
    date: scheduleDate, trainerId: z.string().uuid().optional(),
  }) })),
  asyncHandler(async (req, res) => {
    const result = await bookingsService.occupiedSchedule(String(req.params.id), String(req.query.date), req.query.trainerId as string | undefined);
    res.set('Cache-Control', 'private, no-store');
    return sendSuccess(res, result, 'Occupied schedule fetched');
  }),
);
adminBookingsRouter.post(
  '/bookings/:id/schedule-proposal',
  authorizePermissions('admin.bookings.assign'),
  validateRequest(z.object({ params: bookingIdParamSchema.shape.params, body: z.object({
    date: scheduleDate, startTime: scheduleTime, endTime: scheduleTime,
  }) })),
  asyncHandler(async (req, res) => {
    const result = await bookingsService.proposeSchedule(String(req.params.id), req.user!.id, req.body);
    return sendSuccess(res, result, 'Schedule proposed');
  }),
);

adminBookingsRouter.post(
  '/bookings/:id/review',
  authorizePermissions('admin.bookings.view'),
  validateRequest(adminReviewBookingSchema),
  asyncHandler(bookingsController.adminReviewBooking),
);

adminBookingsRouter.post(
  '/bookings/:id/assign',
  authorizePermissions('admin.bookings.assign'),
  validateRequest(adminAssignBookingSchema),
  asyncHandler(bookingsController.adminAssignBooking),
);

adminBookingsRouter.post(
  '/bookings/:id/reassign',
  authorizePermissions('admin.bookings.assign'),
  validateRequest(adminReassignBookingSchema),
  asyncHandler(bookingsController.adminReassignBooking),
);

adminBookingsRouter.post(
  '/bookings/:id/suggest-timings',
  authorizePermissions('admin.bookings.assign'),
  validateRequest(adminSuggestTimingsSchema),
  asyncHandler(bookingsController.adminSuggestTimings),
);

adminBookingsRouter.post(
  '/bookings/:id/confirm',
  authorizePermissions('admin.bookings.confirm'),
  validateRequest(adminConfirmBookingSchema),
  asyncHandler(bookingsController.adminConfirmBooking),
);

adminBookingsRouter.post(
  '/bookings/:id/complete',
  authorizePermissions('admin.bookings.confirm'),
  validateRequest(adminReviewBookingSchema),
  asyncHandler(bookingsController.adminCompleteBooking),
);

adminBookingsRouter.post(
  '/bookings/:id/cancel',
  authorizePermissions('admin.bookings.confirm'),
  validateRequest(cancelBookingSchema),
  asyncHandler(bookingsController.adminCancelBooking),
);

adminBookingsRouter.post(
  '/bookings/:id/reschedule-decision',
  authorizePermissions('admin.bookings.confirm'),
  validateRequest(adminRescheduleDecisionSchema),
  asyncHandler(bookingsController.adminDecideReschedule),
);

adminBookingsRouter.patch(
  '/bookings/:id/pricing',
  authorizePermissions('admin.bookings.confirm'),
  validateRequest(adminUpdatePricingSchema),
  asyncHandler(bookingsController.adminUpdatePricing),
);

adminBookingsRouter.get(
  '/bookings/:id/messages',
  authorizePermissions('admin.bookings.view'),
  validateRequest(bookingIdParamSchema),
  asyncHandler(bookingsController.adminListMessages),
);

adminBookingsRouter.post(
  '/bookings/:id/messages',
  authorizePermissions('admin.bookings.view'),
  validateRequest(adminSendBookingMessageSchema),
  asyncHandler(bookingsController.adminSendMessage),
);

adminBookingsRouter.post(
  '/bookings/:id/messages/relay',
  authorizePermissions('admin.bookings.view'),
  validateRequest(adminRelayBookingMessageSchema),
  asyncHandler(bookingsController.adminRelayMessage),
);

export const trainerBookingsRouter = Router();

trainerBookingsRouter.get(
  '/bookings/assigned',
  authorizePermissions('trainer.bookings.view'),
  validateRequest(trainerListBookingsSchema),
  asyncHandler(bookingsController.trainerListAssignedBookings),
);

trainerBookingsRouter.get(
  '/bookings/:id',
  authorizePermissions('trainer.bookings.view'),
  validateRequest(bookingIdParamSchema),
  asyncHandler(bookingsController.trainerGetBookingDetail),
);

trainerBookingsRouter.post(
  '/bookings/:id/respond',
  authorizePermissions('trainer.bookings.respond'),
  validateRequest(trainerRespondBookingSchema),
  asyncHandler(bookingsController.trainerRespondBooking),
);

trainerBookingsRouter.post(
  '/bookings/:id/confirm',
  asyncHandler(bookingsController.trainerAttemptConfirmForbidden),
);

trainerBookingsRouter.get(
  '/sessions',
  authorizePermissions('trainer.sessions.view'),
  validateRequest(trainerListSessionsSchema),
  asyncHandler(bookingsController.trainerListSessions),
);

trainerBookingsRouter.get(
  '/bookings/:id/messages',
  authorizePermissions('trainer.bookings.view'),
  validateRequest(bookingIdParamSchema),
  asyncHandler(bookingsController.listTrainerMessages),
);

trainerBookingsRouter.post(
  '/bookings/:id/messages',
  authorizePermissions('trainer.bookings.view'),
  validateRequest(sendBookingMessageSchema),
  asyncHandler(bookingsController.sendTrainerMessage),
);
