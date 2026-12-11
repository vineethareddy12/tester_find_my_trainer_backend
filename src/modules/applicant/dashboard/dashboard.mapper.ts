import { ApplicantDashboardSummaryDto } from './dashboard.dto';
import { ApplicantDashboardSummaryRecord } from './dashboard.types';

export function toApplicantDashboardDto(
  record: ApplicantDashboardSummaryRecord,
): ApplicantDashboardSummaryDto {
  return { ...record };
}

