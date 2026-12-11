import { ProficiencyLevel, TrainingMode, TrainingType } from '@prisma/client';

export interface PublicSkillBadgeDto {
  id: string;
  skillId: string;
  name: string;
  categoryId: string;
  categoryName: string;
  proficiencyLevel: ProficiencyLevel;
  yearsOfExperience: number;
  approvedDemoCount: number;
}

export interface PublicOfferingSummaryDto {
  id: string;
  trainerSkillId: string;
  skillId: string;
  skillName: string;
  trainingMode: TrainingMode;
  trainingType: TrainingType;
  title: string;
  description: string | null;
  courseDurationValue: number;
  courseDurationUnit: string;
  totalSessions: number;
  price: number | null;
  currency: string;
  minBatchSize: number;
  maxBatchSize: number;
  hasApprovedDemo: boolean;
}

export interface PublicTrainerCardDto {
  id: string;
  fullName: string;
  headline: string | null;
  primaryExpertise: string | null;
  photoUrl: string | null;
  experienceYears: number;
  city: string | null;
  state: string | null;
  country: string | null;
  languages: string[];
  modes: TrainingMode[];
  trainingTypes: TrainingType[];
  offlineCities: string[];
  preferredLocations: string[];
  skills: PublicSkillBadgeDto[];
  startingPrice: number | null;
  currency: string;
  rating: number | null;
  reviewCount: number;
  hasApprovedDemo: boolean;
  approvedDemoCount: number;
  minCapacity: number | null;
  maxCapacity: number | null;
}

export interface PublicDemoItemDto {
  id: string;
  title: string;
  description: string | null;
  videoUrl: string;
  mediaManaged: boolean;
  durationSeconds: number | null;
  skillId: string;
  skillName: string;
  categoryId: string;
  categoryName: string;
  trainerId: string;
  trainerName: string;
  trainerHeadline: string | null;
  trainerPhotoUrl: string | null;
  createdAt: string;
}

export interface PublicReviewDto {
  id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  reviewerName: string;
  createdAt: string;
}

export interface PublicTrainerDetailDto extends PublicTrainerCardDto {
  bio: string | null;
  onlinePlatforms: string[];
  primaryTimeZone: string;
  primaryTimeZoneShort: string;
  travelAvailable: boolean;
  maxTravelDistanceKm: number | null;
  experiences: Array<{
    id: string;
    organization: string;
    roleTitle: string;
    startDate: string;
    endDate: string | null;
    isCurrent: boolean;
    description: string | null;
  }>;
  certifications: Array<{
    id: string;
    title: string;
    issuingOrganization: string;
    issueDate: string | null;
    expiryDate: string | null;
    credentialId: string | null;
    credentialUrl: string | null;
  }>;
  approvedDemos: PublicDemoItemDto[];
  offerings: PublicOfferingSummaryDto[];
  reviews: PublicReviewDto[];
}

export interface PublicSkillCategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  skills: Array<{
    id: string;
    name: string;
    slug: string;
    trainerCount: number;
  }>;
}

export interface ContactInquiryResponseDto {
  id: string;
  source: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  trainerName: string | null;
  status: string;
  createdAt: string;
}
