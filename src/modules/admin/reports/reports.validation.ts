import { z } from 'zod';
import { REPORT_CSV_TYPES } from './reports.constants';

export const reportsSummaryQuerySchema = z.object({
  query: z.object({
    months: z.coerce.number().int().min(1).max(24).default(6),
  }),
});

export const reportsExportQuerySchema = z.object({
  query: z.object({
    type: z.enum(REPORT_CSV_TYPES).default('bookings'),
  }),
});
