import { REPORT_CSV_TYPES } from './reports.constants';

export type ReportCsvType = (typeof REPORT_CSV_TYPES)[number];

export interface ReportsSummaryQuery {
  months?: number;
}

export interface ReportsExportQuery {
  type: ReportCsvType;
}
