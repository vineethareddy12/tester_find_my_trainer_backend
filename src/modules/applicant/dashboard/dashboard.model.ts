import { prisma } from '../../../config/database';

export const ApplicantDashboardPrismaModels = {
  applicantProfile: prisma.applicantProfile,
} as const;

