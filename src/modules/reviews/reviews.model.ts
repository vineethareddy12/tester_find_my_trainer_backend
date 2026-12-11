import { prisma } from '../../config/database';

export const ReviewsPrismaModels = {
  trainerReview: prisma.trainerReview,
  booking: prisma.booking,
  trainerProfile: prisma.trainerProfile,
};
