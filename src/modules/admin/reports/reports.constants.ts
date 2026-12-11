import { BookingStatus } from '@prisma/client';

export const REPORT_CSV_TYPES = ['trainers', 'bookings', 'applicants', 'skills', 'corporate'] as const;

export const PENDING_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.REQUESTED,
  BookingStatus.UNDER_ADMIN_REVIEW,
  BookingStatus.ASSIGNED_TO_TRAINER,
  BookingStatus.ACCEPTED_BY_TRAINER,
  BookingStatus.ALTERNATIVE_TRAINER_ASSIGNED,
  BookingStatus.PENDING_ADMIN_CONFIRMATION,
  BookingStatus.RESCHEDULE_REQUESTED,
];
