import { Request, Response } from 'express';
import { ForbiddenError } from '../../common/errors';
import { buildPaginationMeta, sendSuccess } from '../../common/responses';
import { bookingsService } from './bookings.service';
import {
  AdminBookingsFilter,
  ApplicantBookingsFilter,
  TrainerBookingsFilter,
  TrainerSessionsFilter,
} from './bookings.types';

export const bookingsController = {
  // Applicant
  async createRequest(req: Request, res: Response) {
    const data = await bookingsService.createRequest(req.user!.id, req.body);
    return sendSuccess(res, data, 'Booking request submitted for Admin review', 201);
  },

  async listMyBookings(req: Request, res: Response) {
    const q = req.query as unknown as Omit<ApplicantBookingsFilter, 'applicantUserId'>;
    const { items, total } = await bookingsService.listApplicantBookings({
      applicantUserId: req.user!.id,
      status: q.status,
      page: q.page,
      limit: q.limit,
    });
    return sendSuccess(
      res,
      items,
      'Bookings fetched',
      200,
      buildPaginationMeta(q.page, q.limit, total),
    );
  },

  async getMyBookingDetail(req: Request, res: Response) {
    const data = await bookingsService.getApplicantBookingDetail(
      String(req.params.id),
      req.user!.id,
    );
    return sendSuccess(res, data, 'Booking detail fetched');
  },

  async cancelMyBooking(req: Request, res: Response) {
    const data = await bookingsService.cancelByApplicant(
      String(req.params.id),
      req.user!.id,
      req.body.reason,
    );
    return sendSuccess(res, data, 'Booking cancelled');
  },

  async replacementDecision(req: Request, res: Response) {
    const data = await bookingsService.replacementDecision(
      String(req.params.id),
      req.user!.id,
      Boolean(req.body.approved),
      req.body.remarks,
    );
    return sendSuccess(res, data, 'Replacement trainer decision recorded');
  },

  async rescheduleRequest(req: Request, res: Response) {
    const data = await bookingsService.requestReschedule(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    return sendSuccess(res, data, 'Reschedule request submitted for Admin review');
  },

  // Admin
  async adminListBookings(req: Request, res: Response) {
    const q = req.query as unknown as AdminBookingsFilter;
    const { items, total } = await bookingsService.listAdminBookings(q);
    return sendSuccess(
      res,
      items,
      'Admin bookings fetched',
      200,
      buildPaginationMeta(q.page, q.limit, total),
    );
  },

  async adminGetBookingDetail(req: Request, res: Response) {
    const data = await bookingsService.getAdminBookingDetail(String(req.params.id));
    return sendSuccess(res, data, 'Admin booking detail fetched');
  },

  async adminReviewBooking(req: Request, res: Response) {
    const data = await bookingsService.adminStartReview(
      String(req.params.id),
      req.user!.id,
      req.body.adminNotes,
    );
    return sendSuccess(res, data, 'Booking moved to Under Admin Review');
  },

  async adminAssignBooking(req: Request, res: Response) {
    const data = await bookingsService.adminAssignTrainer(
      String(req.params.id),
      req.user!.id,
      req.body.trainerId,
      req.body.notes,
    );
    return sendSuccess(res, data, 'Booking assigned to trainer');
  },

  async adminReassignBooking(req: Request, res: Response) {
    const data = await bookingsService.adminReassignAlternative(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    return sendSuccess(res, data, 'Alternative trainer assigned');
  },

  async adminSuggestTimings(req: Request, res: Response) {
    const data = await bookingsService.adminSuggestTimings(
      String(req.params.id),
      req.user!.id,
      req.body.suggestedSlots,
      req.body.notes,
    );
    return sendSuccess(res, data, 'Alternative timings suggested');
  },

  async adminConfirmBooking(req: Request, res: Response) {
    const data = await bookingsService.adminConfirmBooking(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    return sendSuccess(res, data, 'Booking confirmed');
  },

  async adminCompleteBooking(req: Request, res: Response) {
    const data = await bookingsService.adminCompleteBooking(
      String(req.params.id),
      req.user!.id,
      req.body.adminNotes,
    );
    return sendSuccess(res, data, 'Booking marked completed');
  },

  async adminCancelBooking(req: Request, res: Response) {
    const data = await bookingsService.adminCancelBooking(
      String(req.params.id),
      req.user!.id,
      req.body.reason,
    );
    return sendSuccess(res, data, 'Booking cancelled by Admin');
  },

  async adminDecideReschedule(req: Request, res: Response) {
    const data = await bookingsService.adminDecideReschedule(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    return sendSuccess(res, data, 'Reschedule decision processed');
  },

  // Trainer
  async trainerListAssignedBookings(req: Request, res: Response) {
    const q = req.query as unknown as Omit<TrainerBookingsFilter, 'userId'>;
    const { items, total } = await bookingsService.listTrainerBookings({
      userId: req.user!.id,
      tab: q.tab,
      page: q.page,
      limit: q.limit,
    });
    return sendSuccess(
      res,
      items,
      'Assigned trainer bookings fetched',
      200,
      buildPaginationMeta(q.page, q.limit, total),
    );
  },

  async trainerGetBookingDetail(req: Request, res: Response) {
    const data = await bookingsService.getTrainerBookingDetail(
      String(req.params.id),
      req.user!.id,
    );
    return sendSuccess(res, data, 'Assigned booking detail fetched');
  },

  async trainerRespondBooking(req: Request, res: Response) {
    const data = await bookingsService.trainerRespond(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    return sendSuccess(res, data, 'Trainer response recorded');
  },

  async trainerAttemptConfirmForbidden() {
    throw new ForbiddenError('Only Admin can issue final booking confirmation');
  },

  async trainerListSessions(req: Request, res: Response) {
    const q = req.query as unknown as Omit<TrainerSessionsFilter, 'userId'>;
    const { items, total } = await bookingsService.listTrainerSessions({
      userId: req.user!.id,
      tab: q.tab,
      page: q.page,
      limit: q.limit,
    });
    return sendSuccess(
      res,
      items,
      'Trainer sessions fetched',
      200,
      buildPaginationMeta(q.page, q.limit, total),
    );
  },

  // Admin Pricing & Relay Messaging
  async adminUpdatePricing(req: Request, res: Response) {
    const data = await bookingsService.adminUpdatePricing(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    return sendSuccess(res, data, 'Session pricing updated by Admin');
  },

  async listApplicantMessages(req: Request, res: Response) {
    const data = await bookingsService.listApplicantMessages(String(req.params.id), req.user!.id);
    return sendSuccess(res, data, 'Booking messages fetched');
  },

  async sendApplicantMessage(req: Request, res: Response) {
    const data = await bookingsService.sendApplicantMessage(
      String(req.params.id),
      req.user!.id,
      req.body.body,
    );
    return sendSuccess(res, data, 'Message sent to Operations Coordinator', 201);
  },

  async listTrainerMessages(req: Request, res: Response) {
    const data = await bookingsService.listTrainerMessages(String(req.params.id), req.user!.id);
    return sendSuccess(res, data, 'Assigned booking messages fetched');
  },

  async sendTrainerMessage(req: Request, res: Response) {
    const data = await bookingsService.sendTrainerMessage(
      String(req.params.id),
      req.user!.id,
      req.body.body,
    );
    return sendSuccess(res, data, 'Message sent to Operations Coordinator', 201);
  },

  async adminListMessages(req: Request, res: Response) {
    const data = await bookingsService.adminListBookingMessages(String(req.params.id));
    return sendSuccess(res, data, 'Admin booking relay channels fetched');
  },

  async adminSendMessage(req: Request, res: Response) {
    const data = await bookingsService.adminSendMessage(
      String(req.params.id),
      req.user!.id,
      { channel: req.body.channel, body: req.body.body },
    );
    return sendSuccess(res, data, 'Message sent via coordinator channel', 201);
  },

  async adminRelayMessage(req: Request, res: Response) {
    const data = await bookingsService.adminSendMessage(
      String(req.params.id),
      req.user!.id,
      {
        channel: req.body.targetChannel,
        body: req.body.body,
        relayedFromId: req.body.sourceMessageId,
      },
    );
    return sendSuccess(res, data, 'Message relayed to target channel', 201);
  },
};
