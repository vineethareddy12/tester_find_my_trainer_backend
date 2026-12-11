import { TrainingMode, TrainingType } from '@prisma/client';
import { PUBLIC_SORT_VALUES } from './public.constants';

export type PublicSortOption = (typeof PUBLIC_SORT_VALUES)[number];

export interface PublicTrainersFilter {
  q?: string;
  skillId?: string;
  categoryId?: string;
  applicantType?: 'INDIVIDUAL' | 'CORPORATE';
  trainingMode?: TrainingMode;
  trainingType?: TrainingType;
  minExperience?: number;
  maxExperience?: number;
  city?: string;
  location?: string;
  language?: string;
  minBatchCapacity?: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  hasApprovedDemo?: boolean;
  sort: PublicSortOption;
  page: number;
  limit: number;
}

export interface PublicDemosFilter {
  skillId?: string;
  categoryId?: string;
  q?: string;
  page: number;
  limit: number;
}

export interface ContactInquiryInput {
  source?: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  trainerProfileId?: string;
  trainerName?: string;
  skillName?: string;
  offeringTitle?: string;
  preferredMode?: string;
  preferredDate?: string;
  trainingType?: 'INDIVIDUAL' | 'CORPORATE';
  learnersCount?: number;
}

export interface TrainerBookingInquiryInput {
  name: string;
  email: string;
  phone: string;
  trainerProfileId?: string;
  trainerName?: string;
  skillName?: string;
  offeringTitle?: string;
  preferredMode?: string;
  preferredDate?: string;
  trainingType?: 'INDIVIDUAL' | 'CORPORATE';
  learnersCount?: number;
  message?: string;
}
