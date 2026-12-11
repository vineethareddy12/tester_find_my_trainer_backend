import { ApplicantType, TrainingMode, UserStatus } from '@prisma/client';

export interface UpdateMyApplicantProfileInput {
  fullName?: string;
  phone?: string | null;
  applicantType?: ApplicantType;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  organizationName?: string | null;
  educationOrRole?: string | null;
  preferredMode?: TrainingMode | null;
  bio?: string | null;
  learningGoals?: string | null;
}

export interface AdminApplicantsFilter {
  page: number;
  limit: number;
  search?: string;
  applicantType?: ApplicantType;
  status?: UserStatus;
}
