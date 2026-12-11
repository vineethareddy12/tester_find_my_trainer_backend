import { ApplicantType } from '@prisma/client';

export interface ApplicantDashboardSummaryDto {
  applicantType: ApplicantType;
  city: string | null;
  organizationName: string | null;
}

