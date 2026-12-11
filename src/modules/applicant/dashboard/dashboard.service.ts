import { NotFoundError } from '../../../common/errors';
import { toApplicantDashboardDto } from './dashboard.mapper';
import { applicantDashboardRepository } from './dashboard.repository';

export const applicantDashboardService = {
  async getSummary(userId: string) {
    const summary = await applicantDashboardRepository.findSummaryByUserId(userId);
    if (!summary) throw new NotFoundError('Applicant profile not found');
    return toApplicantDashboardDto(summary);
  },
};

