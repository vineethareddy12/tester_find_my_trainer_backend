import { prisma } from '../../../config/database';

export const ApplicantProfilePrismaModels = {
  applicantProfile: prisma.applicantProfile,
  user: prisma.user,
  adminAuditLog: prisma.adminAuditLog,
};
