import { ApplicantType } from '@prisma/client';

export interface ApplicantDashboardSummaryRecord {
  applicantType: ApplicantType;
  city: string | null;
  organizationName: string | null;
}

