import { toAdminDashboardOverviewDto } from './dashboard.mapper';
import { adminDashboardRepository } from './dashboard.repository';

export const adminDashboardService = {
  async getOverview() {
    const counts = await adminDashboardRepository.getOverviewCounts();
    return toAdminDashboardOverviewDto(counts);
  },
};
