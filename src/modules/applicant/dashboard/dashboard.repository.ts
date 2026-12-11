import { ApplicantDashboardPrismaModels } from './dashboard.model';
import { ApplicantDashboardSummaryRecord } from './dashboard.types';

export const applicantDashboardRepository = {
  async findSummaryByUserId(userId: string): Promise<ApplicantDashboardSummaryRecord | null> {
    return ApplicantDashboardPrismaModels.applicantProfile.findUnique({
      where: { userId },
      select: {
        applicantType: true,
        city: true,
        organizationName: true,
      },
    });
  },
};

