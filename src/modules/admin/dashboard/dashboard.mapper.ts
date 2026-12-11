import { AdminDashboardOverviewDto } from './dashboard.dto';
import { AdminDashboardOverviewRecord } from './dashboard.types';

export function toAdminDashboardOverviewDto(
  record: AdminDashboardOverviewRecord,
): AdminDashboardOverviewDto {
  return { ...record };
}
