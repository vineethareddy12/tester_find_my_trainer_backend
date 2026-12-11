import { prisma } from '../../config/database';

export const UsersPrismaModels = {
  user: prisma.user,
  adminProfile: prisma.adminProfile,
  session: prisma.session,
} as const;
