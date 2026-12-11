import { BookingStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import { BadRequestError, ConflictError } from '../../common/errors';
import { formatUtcDateOnly, localDateTimeToUtc, parseUtcDateOnly } from '../../common/utils/timezone.utils';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const proposalSchema = z.object({
  id: z.string().uuid(),
  trainerId: z.string().uuid(),
  date: z.string().regex(datePattern),
  startTime: z.string().regex(timePattern),
  endTime: z.string().regex(timePattern),
  timeZone: z.string(),
  // Old time-only proposals are readable but cannot be accepted or finalized.
  applicantFee: z.number().finite().nonnegative().optional(),
  applicantCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'STALE']),
});
export type ScheduleProposal = z.infer<typeof proposalSchema>;
export function readScheduleProposal(value: unknown): ScheduleProposal | null {
  const parsed = proposalSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
export function realDate(date: string) {
  const parsed = parseUtcDateOnly(date);
  if (!datePattern.test(date) || !Number.isFinite(parsed.getTime()) || formatUtcDateOnly(parsed) !== date) {
    throw new BadRequestError('Enter a real calendar date');
  }
  return parsed;
}
function localStamp(instant: Date, timeZone: string) {
  const fields = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone,
  }).formatToParts(instant);
  return Object.fromEntries(fields.map(({ type, value }) => [type, value]));
}
export function sessionWindow(date: string, start: string, end: string, zone: string, options: { allowPast?: boolean } = {}) {
  const day = realDate(date);
  if (!timePattern.test(start) || !timePattern.test(end) || start >= end) {
    throw new BadRequestError('Choose a start time before the end time on the same date');
  }
  const from = localDateTimeToUtc(date, start, zone);
  const to = localDateTimeToUtc(date, end, zone);
  const matches = (instant: Date, time: string) => {
    const stamp = localStamp(instant, zone);
    return `${stamp.year}-${stamp.month}-${stamp.day} ${stamp.hour}:${stamp.minute}` === `${date} ${time}`;
  };
  if (!matches(from, start) || !matches(to, end) || from >= to) {
    throw new BadRequestError('That time does not exist in the booking time zone');
  }
  if (!options.allowPast && from.getTime() <= Date.now()) throw new BadRequestError('Choose a future session time');
  return { day, from, to };
}
export async function lockBooking(tx: Prisma.TransactionClient, bookingId: string) {
  await tx.$queryRaw`SELECT id FROM "bookings" WHERE id = CAST(${bookingId} AS uuid) FOR UPDATE`;
}
export async function lockTrainer(tx: Prisma.TransactionClient, trainerId: string) {
  await tx.$queryRaw`SELECT id FROM "trainer_profiles" WHERE id = CAST(${trainerId} AS uuid) FOR UPDATE`;
}
export async function trainerOccupied(
  tx: Prisma.TransactionClient,
  trainerId: string,
  date: string,
  timeZone: string,
  excludeBookingId?: string,
) {
  const day = realDate(date);
  const nextDate = formatUtcDateOnly(new Date(day.getTime() + 86_400_000));
  const from = localDateTimeToUtc(date, '00:00', timeZone);
  const to = localDateTimeToUtc(nextDate, '00:00', timeZone);
  const [bookings, blocked] = await Promise.all([
    tx.booking.findMany({
      where: {
        assignedTrainerId: trainerId, ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        status: { in: [BookingStatus.CONFIRMED, BookingStatus.RESCHEDULE_REQUESTED] },
        OR: [
          { confirmedStartUtc: { lt: to }, confirmedEndUtc: { gt: from } },
          { confirmedStartUtc: null, confirmedDate: day, confirmedStartTime: { not: null }, confirmedEndTime: { not: null } },
        ],
      },
      select: { confirmedStartUtc: true, confirmedEndUtc: true, confirmedDate: true, confirmedStartTime: true, confirmedEndTime: true, timeZone: true },
    }),
    tx.trainerBlockedDate.findMany({ where: { trainerProfileId: trainerId, startDate: { lte: day }, endDate: { gte: day } } }),
  ]);
  const clock = (stamp: Date) => {
    const parts = localStamp(stamp, timeZone);
    return `${parts.hour}:${parts.minute}`;
  };
  return [
    ...bookings.flatMap((entry) => {
      const fromUtc = entry.confirmedStartUtc ?? (entry.confirmedDate && entry.confirmedStartTime
        ? localDateTimeToUtc(formatUtcDateOnly(entry.confirmedDate), entry.confirmedStartTime, entry.timeZone) : null);
      const toUtc = entry.confirmedEndUtc ?? (entry.confirmedDate && entry.confirmedEndTime
        ? localDateTimeToUtc(formatUtcDateOnly(entry.confirmedDate), entry.confirmedEndTime, entry.timeZone) : null);
      if (!fromUtc || !toUtc || fromUtc >= to || toUtc <= from) return [];
      return [{ startTime: fromUtc <= from ? '00:00' : clock(fromUtc), endTime: toUtc >= to ? '24:00' : clock(toUtc), kind: 'BOOKING' as const }];
    }),
    ...blocked.map((entry) => ({
      startTime: entry.allDay ? '00:00' : entry.startTime ?? '00:00',
      endTime: entry.allDay ? '24:00' : entry.endTime ?? '24:00',
      kind: 'BLOCKED' as const,
    })),
  ].sort((a, b) => a.startTime.localeCompare(b.startTime));
}
export async function assertNoOccupiedWindow(
  tx: Prisma.TransactionClient, trainerId: string, proposal: Pick<ScheduleProposal, 'date' | 'startTime' | 'endTime' | 'timeZone'>, bookingId: string,
) {
  const occupied = await trainerOccupied(tx, trainerId, proposal.date, proposal.timeZone, bookingId);
  if (occupied.some((entry) => entry.startTime < proposal.endTime && entry.endTime > proposal.startTime)) {
    throw new ConflictError('This trainer is already occupied at that time. Propose another time.');
  }
}
