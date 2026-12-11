import { prisma } from '../../../config/database';

export const ReportsPrismaModels = {
  trainerProfile: prisma.trainerProfile,
  applicantProfile: prisma.applicantProfile,
  booking: prisma.booking,
  bookingConfirmation: prisma.bookingConfirmation,
  corporateTrainingRequest: prisma.corporateTrainingRequest,
  adminAuditLog: prisma.adminAuditLog,
  trainerReview: prisma.trainerReview,
  skillDemoVideo: prisma.skillDemoVideo,
};
