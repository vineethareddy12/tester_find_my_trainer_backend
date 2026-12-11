import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { ConflictError, NotFoundError } from '../../../common/errors';
import { buildPaginationMeta, sendSuccess } from '../../../common/responses';
import { prisma } from '../../../config/database';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { lockBooking } from '../../bookings/bookings.coordination';
import { payableStatuses } from './payments.service';

export const adminPaymentsRouter = Router();
adminPaymentsRouter.use('/payments', authorizePermissions('admin.corporate.manage'));

const listSchema = z.object({ query: z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
}) });
const bookingParam = { bookingId: z.string().uuid() };
const receiptSchema = z.object({ params: z.object(bookingParam), body: z.object({
  receiptId: z.string().uuid(),
  amount: z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/, 'Enter a positive amount with up to two decimal places')
    .refine(value => Number(value) > 0, 'Amount must be greater than zero'),
  currency: z.string().regex(/^[A-Z]{3}$/),
  reference: z.string().trim().min(2).max(200),
}) });
const voidSchema = z.object({
  params: z.object({ ...bookingParam, receiptId: z.string().uuid() }),
  body: z.object({ reason: z.string().trim().min(5).max(300) }),
});
const bookingInclude = {
  confirmation: { select: { finalFee: true, currency: true } },
  applicantUser: { select: { fullName: true } },
  sourceInquiry: { select: { name: true } },
  paymentReceipts: {
    orderBy: { recordedAt: 'desc' },
    select: { id: true, amount: true, currency: true, reference: true, recordedAt: true, voidedAt: true, voidReason: true },
  },
} satisfies Prisma.BookingInclude;
type PaymentBooking = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

function paymentRow(booking: PaymentBooking) {
  const fee = booking.confirmation!.finalFee;
  const received = booking.paymentReceipts.filter(r => !r.voidedAt)
    .reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0));
  const payable = payableStatuses.includes(booking.status);
  const outstanding = payable ? Prisma.Decimal.max(0, fee.minus(received)) : new Prisma.Decimal(0);
  return {
    id: booking.id, bookingNumber: booking.bookingNumber,
    clientName: booking.guestBooking ? booking.sourceInquiry?.name ?? booking.applicantUser.fullName : booking.applicantUser.fullName,
    currency: booking.confirmation!.currency, booked: fee.toFixed(2), received: received.toFixed(2),
    outstanding: outstanding.toFixed(2),
    status: booking.status === 'CANCELLED' ? 'CANCELLED' : fee.isZero() ? 'NO_FEE'
      : outstanding.isZero() ? 'PAID' : received.isZero() ? 'UNPAID' : 'PARTIAL',
    canRecord: payable && outstanding.gt(0), receipts: booking.paymentReceipts,
  };
}

adminPaymentsRouter.get('/payments', validateRequest(listSchema), asyncHandler(async (req, res) => {
  const { page, search } = listSchema.shape.query.parse(req.query);
  const limit = 20;
  const where: Prisma.BookingWhereInput = {
    confirmation: { isNot: null },
    AND: [
      { OR: [{ status: { in: payableStatuses } }, { paymentReceipts: { some: {} } }] },
      ...(search ? [{ OR: [
        { bookingNumber: { contains: search, mode: Prisma.QueryMode.insensitive } },
        { applicantUser: { fullName: { contains: search, mode: Prisma.QueryMode.insensitive } } },
        { sourceInquiry: { name: { contains: search, mode: Prisma.QueryMode.insensitive } } },
      ] }] : []),
    ],
  };
  const [bookings, total, legacy] = await prisma.$transaction([
    prisma.booking.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: bookingInclude }),
    prisma.booking.count({ where }),
    prisma.platformSetting.findUnique({ where: { key: 'admin.payments' }, select: { value: true } }),
  ]);
  return sendSuccess(res, {
    items: bookings.map(paymentRow),
    legacy: Array.isArray(legacy?.value) ? legacy.value : [],
  }, 'Booking payments fetched', 200, buildPaginationMeta(page, limit, total));
}));

adminPaymentsRouter.post('/payments/:bookingId/receipts', validateRequest(receiptSchema), asyncHandler(async (req, res) => {
  const bookingId = String(req.params.bookingId);
  const { receiptId, amount, currency, reference } = receiptSchema.shape.body.parse(req.body);
  const receiptAmount = new Prisma.Decimal(amount);
  const actor = req.user!.id;
  const result = await prisma.$transaction(async tx => {
    await lockBooking(tx, bookingId);
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: bookingInclude });
    if (!booking?.confirmation) throw new NotFoundError('Confirmed booking fee not found');
    const prior = booking.paymentReceipts.find(row => row.id === receiptId);
    if (prior) {
      if (prior.reference !== reference || prior.currency !== currency || !prior.amount.eq(receiptAmount)) {
        throw new ConflictError('This receipt request has already been used');
      }
      return paymentRow(booking);
    }
    const summary = paymentRow(booking);
    if (!summary.canRecord || receiptAmount.gt(summary.outstanding)) {
      throw new ConflictError('The amount exceeds the current balance or this booking cannot accept a payment');
    }
    if (currency !== summary.currency) throw new ConflictError('The booking currency changed; refresh and try again');
    if (booking.paymentReceipts.some(row => !row.voidedAt && row.reference.toLowerCase() === reference.toLowerCase())) {
      throw new ConflictError('This payment reference is already recorded for the booking');
    }
    const receipt = await tx.bookingPaymentReceipt.create({
      data: { id: receiptId, bookingId, amount: receiptAmount, currency, reference, recordedById: actor },
    });
    await tx.adminAuditLog.create({ data: {
      adminUserId: actor, action: 'BOOKING_PAYMENT_RECORDED', targetEntity: 'Booking', targetId: bookingId,
      metadata: { receiptId, amount: receiptAmount.toFixed(2), currency },
    } });
    return paymentRow({ ...booking, paymentReceipts: [receipt, ...booking.paymentReceipts] });
  });
  return sendSuccess(res, result, 'Payment recorded', 201);
}));

adminPaymentsRouter.patch('/payments/:bookingId/receipts/:receiptId/void', validateRequest(voidSchema), asyncHandler(async (req, res) => {
  const bookingId = String(req.params.bookingId);
  const receiptId = String(req.params.receiptId);
  const actor = req.user!.id;
  const { reason } = voidSchema.shape.body.parse(req.body);
  const result = await prisma.$transaction(async tx => {
    await lockBooking(tx, bookingId);
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: bookingInclude });
    const receipt = booking?.paymentReceipts.find(row => row.id === receiptId);
    if (!booking?.confirmation || !receipt) throw new NotFoundError('Booking payment receipt not found');
    if (receipt.voidedAt) return paymentRow(booking);
    const updated = await tx.bookingPaymentReceipt.update({ where: { id: receiptId }, data: {
      voidedAt: new Date(), voidedById: actor, voidReason: reason,
    } });
    await tx.adminAuditLog.create({ data: {
      adminUserId: actor, action: 'BOOKING_PAYMENT_VOIDED', targetEntity: 'Booking', targetId: bookingId,
      metadata: { receiptId, reason },
    } });
    return paymentRow({ ...booking, paymentReceipts: booking.paymentReceipts.map(row => row.id === receiptId ? updated : row) });
  });
  return sendSuccess(res, result, 'Receipt voided');
}));
