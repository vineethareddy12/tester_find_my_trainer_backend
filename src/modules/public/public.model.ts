import { prisma } from '../../config/database';

export const PublicPrismaModels = {
  trainerProfile: prisma.trainerProfile,
  trainerDocument: prisma.trainerDocument,
  skillCategory: prisma.skillCategory,
  skill: prisma.skill,
  trainerReview: prisma.trainerReview,
  contactInquiry: prisma.contactInquiry,
};
