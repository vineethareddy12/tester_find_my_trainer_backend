import { PaymentGatewayStatus } from '../../../integrations/payments/payment.interface';

export interface ReportsKpiDto {
  totalTrainers: number;
  publishedTrainers: number;
  pendingTrainerApprovals: number;
  pendingDemoReviews: number;
  totalApplicants: number;
  studentApplicants: number;
  corporateApplicants: number;
  totalBookings: number;
  pendingBookings: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledOrRejectedBookings: number;
  averageTurnaroundHours: number;
  repeatApplicantRatePct: number;
  totalCorporateRequests: number;
  confirmedCorporateBookings: number;
  pendingReviewsModeration: number;
  paymentGateway: PaymentGatewayStatus;
}

export interface ChartCountItemDto {
  label: string;
  count: number;
}

export interface TopTrainerReportDto {
  id: string;
  fullName: string;
  averageRating: number | null;
  reviewCount: number;
  completedSessions: number;
  confirmedSessions: number;
  isPublished: boolean;
}

export interface RecentActivityItemDto {
  id: string;
  action: string;
  targetEntity: string;
  actorName: string;
  createdAt: string;
}

export interface AdminReportsSummaryDto {
  kpis: ReportsKpiDto;
  bookingPayments: Array<{ currency: string; booked: string; received: string; outstanding: string }>;
  bookingStatusDistribution: ChartCountItemDto[];
  modeDistribution: ChartCountItemDto[];
  skillDemand: ChartCountItemDto[];
  monthlyBookingTrends: ChartCountItemDto[];
  topTrainers: TopTrainerReportDto[];
  recentActivity: RecentActivityItemDto[];
}
