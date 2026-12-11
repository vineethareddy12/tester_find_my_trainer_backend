import { Prisma, UserStatus } from '@prisma/client';
import { prisma } from '../../../config/database';
import { ApplicantProfilePrismaModels } from './profile.model';
import { AdminApplicantsFilter, UpdateMyApplicantProfileInput } from './profile.types';
import { ApplicantProfileWithUser } from './profile.mapper';

const USER_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  status: true,
  createdAt: true,
} as const;

export const applicantProfileRepository = {
  async findByUserId(userId: string): Promise<ApplicantProfileWithUser | null> {
    return ApplicantProfilePrismaModels.applicantProfile.findUnique({
      where: { userId },
      include: { user: { select: USER_SELECT } },
    });
  },

  async createForUser(userId: string): Promise<ApplicantProfileWithUser> {
    return ApplicantProfilePrismaModels.applicantProfile.create({
      data: { userId },
      include: { user: { select: USER_SELECT } },
    });
  },

  async updateByUserId(
    userId: string,
    input: UpdateMyApplicantProfileInput,
  ): Promise<ApplicantProfileWithUser> {
    const { fullName, phone, ...profileFields } = input;

    return prisma.$transaction(async (tx) => {
      if (fullName !== undefined || phone !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(fullName !== undefined ? { fullName } : {}),
            ...(phone !== undefined ? { phone } : {}),
          },
        });
      }

      return tx.applicantProfile.update({
        where: { userId },
        data: profileFields,
        include: { user: { select: USER_SELECT } },
      });
    });
  },

  async findManyAdmin(
    filter: AdminApplicantsFilter,
  ): Promise<{ items: ApplicantProfileWithUser[]; total: number }> {
    const where: Prisma.ApplicantProfileWhereInput = {
      ...(filter.applicantType ? { applicantType: filter.applicantType } : {}),
      ...(filter.status ? { user: { status: filter.status } } : {}),
      ...(filter.search
        ? {
            OR: [
              { user: { fullName: { contains: filter.search, mode: 'insensitive' } } },
              { user: { email: { contains: filter.search, mode: 'insensitive' } } },
              { city: { contains: filter.search, mode: 'insensitive' } },
              { organizationName: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      ApplicantProfilePrismaModels.applicantProfile.findMany({
        where,
        include: { user: { select: USER_SELECT } },
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      ApplicantProfilePrismaModels.applicantProfile.count({ where }),
    ]);

    return { items, total };
  },

  async findByIdAdmin(id: string): Promise<ApplicantProfileWithUser | null> {
    return ApplicantProfilePrismaModels.applicantProfile.findUnique({
      where: { id },
      include: { user: { select: USER_SELECT } },
    });
  },

  async updateApplicantStatusAdmin(
    id: string,
    userId: string,
    status: UserStatus,
    adminUserId: string,
    reason?: string,
  ): Promise<ApplicantProfileWithUser> {
    return prisma.$transaction(async (tx) => {
      const transition = await tx.user.updateMany({
        where: { id: userId, status: { not: status } },
        data: { status },
      });

      // Revoke on suspension and clear legacy sessions on reactivation.
      // Re-saving an already active account must not sign the applicant out.
      if (status === UserStatus.SUSPENDED || transition.count > 0) {
        await tx.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: status === UserStatus.SUSPENDED ? 'APPLICANT_SUSPENDED' : 'APPLICANT_ACTIVATED',
          targetEntity: 'applicant_profile',
          targetId: id,
          metadata: {
            applicantUserId: userId,
            status,
            ...(reason ? { reason } : {}),
          },
        },
      });

      return tx.applicantProfile.findUniqueOrThrow({
        where: { id },
        include: { user: { select: USER_SELECT } },
      });
    });
  },
};
