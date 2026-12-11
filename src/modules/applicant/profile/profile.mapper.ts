import { ApplicantProfile, User } from '@prisma/client';
import { AdminApplicantDetailDto, ApplicantProfileDto } from './profile.dto';

export type ApplicantProfileWithUser = ApplicantProfile & {
  user: Pick<User, 'id' | 'fullName' | 'email' | 'phone' | 'status' | 'createdAt'>;
};

export function computeApplicantCompletionPct(record: ApplicantProfileWithUser): number {
  const checks = [
    Boolean(record.user.fullName?.trim()),
    Boolean(record.user.phone?.trim()),
    Boolean(record.city?.trim()),
    Boolean(record.country?.trim()),
    Boolean(record.educationOrRole?.trim() || record.organizationName?.trim()),
    Boolean(record.preferredMode),
    Boolean(record.learningGoals?.trim()),
  ];
  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}

export function toApplicantProfileDto(record: ApplicantProfileWithUser): ApplicantProfileDto {
  return {
    id: record.id,
    userId: record.userId,
    fullName: record.user.fullName,
    email: record.user.email,
    phone: record.user.phone,
    status: record.user.status,
    applicantType: record.applicantType,
    city: record.city,
    state: record.state,
    country: record.country,
    organizationName: record.organizationName,
    educationOrRole: record.educationOrRole,
    preferredMode: record.preferredMode,
    bio: record.bio,
    learningGoals: record.learningGoals,
    profileCompletionPct: computeApplicantCompletionPct(record),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function toAdminApplicantDetailDto(record: ApplicantProfileWithUser): AdminApplicantDetailDto {
  return {
    ...toApplicantProfileDto(record),
    bookingSummary: {
      totalRequests: 0,
      pendingRequests: 0,
      confirmedBookings: 0,
      note: 'Centralized booking requests & assignment history will appear here once Phase 5 booking workflow is active.',
    },
  };
}
