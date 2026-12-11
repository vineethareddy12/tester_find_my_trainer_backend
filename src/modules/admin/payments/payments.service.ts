import { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../../../config/database';

export const payableStatuses: BookingStatus[] = ['CONFIRMED', 'COMPLETED', 'RESCHEDULE_REQUESTED'];

export const paymentSummary = async () => {
  const rows = await prisma.$queryRaw<Array<{
    currency: string; booked: Prisma.Decimal; received: Prisma.Decimal; outstanding: Prisma.Decimal;
  }>>`
    SELECT c.currency, SUM(c.final_fee) AS booked,
      SUM(COALESCE(r.received, 0)) AS received,
      SUM(GREATEST(c.final_fee - COALESCE(r.received, 0), 0)) AS outstanding
    FROM booking_confirmations c
    JOIN bookings b ON b.id = c.booking_id
    LEFT JOIN (
      SELECT booking_id, SUM(amount) AS received FROM booking_payment_receipts
        WHERE voided_at IS NULL GROUP BY booking_id
    ) r ON r.booking_id = b.id
    WHERE b.status IN ('CONFIRMED', 'COMPLETED', 'RESCHEDULE_REQUESTED')
    GROUP BY c.currency ORDER BY c.currency
  `;
  return rows.map(({ currency, booked, received, outstanding }) => ({
    currency, booked: booked.toFixed(2), received: received.toFixed(2), outstanding: outstanding.toFixed(2),
  }));
};
