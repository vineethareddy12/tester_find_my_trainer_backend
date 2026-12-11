import { prisma } from '../../config/database';

export const CorporatePrismaModels = {
  corporateClient: prisma.corporateClient,
  corporateTrainingRequest: prisma.corporateTrainingRequest,
  corporateTrainerShortlist: prisma.corporateTrainerShortlist,
  corporateQuotation: prisma.corporateQuotation,
  trainerProfile: prisma.trainerProfile,
  trainerSkill: prisma.trainerSkill,
  booking: prisma.booking,
  bookingConfirmation: prisma.bookingConfirmation,
  bookingParticipant: prisma.bookingParticipant,
  bookingStatusHistory: prisma.bookingStatusHistory,
};
