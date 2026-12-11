import { prisma } from '../../config/database';

export const BookingsPrismaModels = {
  booking: prisma.booking,
  bookingAssignment: prisma.bookingAssignment,
  bookingResponse: prisma.bookingResponse,
  bookingConfirmation: prisma.bookingConfirmation,
  bookingParticipant: prisma.bookingParticipant,
  bookingStatusHistory: prisma.bookingStatusHistory,
  bookingMessage: prisma.bookingMessage,
  trainerProfile: prisma.trainerProfile,
  trainerSkill: prisma.trainerSkill,
  trainingOffering: prisma.trainingOffering,
  availabilitySlot: prisma.availabilitySlot,
  batchGroup: prisma.batchGroup,
};
