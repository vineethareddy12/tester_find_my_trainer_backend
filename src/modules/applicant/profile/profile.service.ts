import { BookingStatus, UserStatus } from '@prisma/client';
import { prisma } from '../../../config/database';
import { NotFoundError } from '../../../common/errors';
import { toAdminApplicantDetailDto, toApplicantProfileDto } from './profile.mapper';
import { applicantProfileRepository } from './profile.repository';
import { AdminApplicantsFilter, UpdateMyApplicantProfileInput } from './profile.types';

async function toAdminDetailWithBookings(record: Parameters<typeof toAdminApplicantDetailDto>[0]) {
  const rows = await prisma.booking.groupBy({ by: ['status'], where: { applicantUserId: record.userId }, _count: { _all: true } });
  const totalRequests = rows.reduce((count, row) => count + row._count._all, 0);
  const nonPending: BookingStatus[] = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.REJECTED_BY_TRAINER];
  return { ...toAdminApplicantDetailDto(record), bookingSummary: {
    totalRequests,
    pendingRequests: rows.filter(row => !nonPending.includes(row.status)).reduce((n, row) => n + row._count._all, 0),
    confirmedBookings: rows.find(row => row.status === BookingStatus.CONFIRMED)?._count._all ?? 0,
    note: 'Counts reflect this applicant’s booking records.',
  } };
}

export const applicantProfileService = {
  async getMyProfile(userId: string) {
    let record = await applicantProfileRepository.findByUserId(userId);
    if (!record) {
      record = await applicantProfileRepository.createForUser(userId);
    }
    return toApplicantProfileDto(record);
  },

  async updateMyProfile(userId: string, input: UpdateMyApplicantProfileInput) {
    const existing = await applicantProfileRepository.findByUserId(userId);
    if (!existing) {
      await applicantProfileRepository.createForUser(userId);
    }
    const updated = await applicantProfileRepository.updateByUserId(userId, input);
    return toApplicantProfileDto(updated);
  },

  async listAdminApplicants(filter: AdminApplicantsFilter) {
    const { items, total } = await applicantProfileRepository.findManyAdmin(filter);
    return {
      items: items.map(toApplicantProfileDto),
      total,
    };
  },

  async getAdminApplicantDetail(id: string) {
    const record = await applicantProfileRepository.findByIdAdmin(id);
    if (!record) {
      throw new NotFoundError('Applicant not found');
    }
    return toAdminDetailWithBookings(record);
  },

  async updateAdminApplicantStatus(
    id: string,
    status: UserStatus,
    adminUserId: string,
    reason?: string,
  ) {
    const existing = await applicantProfileRepository.findByIdAdmin(id);
    if (!existing) {
      throw new NotFoundError('Applicant not found');
    }

    const updated = await applicantProfileRepository.updateApplicantStatusAdmin(
      id,
      existing.userId,
      status,
      adminUserId,
      reason,
    );

    return toAdminDetailWithBookings(updated);
  },
};
