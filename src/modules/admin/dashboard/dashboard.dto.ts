import { AdminTrainerProgressItem } from './dashboard.types';

export interface AdminDashboardOverviewDto {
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
