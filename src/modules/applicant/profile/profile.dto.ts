import { ApplicantType, TrainingMode, UserStatus } from '@prisma/client';

export interface ApplicantProfileDto {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  applicantType: ApplicantType;
  city: string | null;
  state: string | null;
  country: string | null;
  organizationName: string | null;
  educationOrRole: string | null;
  preferredMode: TrainingMode | null;
  bio: string | null;
  learningGoals: string | null;
  profileCompletionPct: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminApplicantDetailDto extends ApplicantProfileDto {
  bookingSummary: {
    totalRequests: number;
    pendingRequests: number;
    confirmedBookings: number;
    note: string;
  };
}
