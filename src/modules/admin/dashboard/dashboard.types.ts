import { TrainerAccountStatus } from '@prisma/client';
import { TrainerOnboardingProgress } from '../../trainer/trainer.shared';

export interface AdminTrainerProgressItem {
  id: string;
  fullName: string;
  email: string;
  accountStatus: TrainerAccountStatus;
  isPublished: boolean;
  profileCompletionPct: number;
  onboardingProgress: TrainerOnboardingProgress;
  onboardingSubmitted: boolean;
  readyToInterview: boolean;
  interviewStatus: string;
  interviewResult: string | null;
}

export interface AdminDashboardOverviewRecord {
  totalUsers: number;
  activeUsers: number;
  totalTrainers: number;
  publishedTrainers: number;
  pendingTrainerApprovals: number;
  pendingDemoReviews: number;
  readyForInterviewCount: number;
  scheduledInterviewCount: number;
  totalApplicants: number;
  recentAuditCount: number;
  activeOfferingsCount: number;
  activeSchedulesCount: number;
  bookableSlotsCount: number;
  trainerProgressList: AdminTrainerProgressItem[];
}
