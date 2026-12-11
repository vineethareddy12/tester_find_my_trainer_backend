import { ApprovalStatus, TrainerAccountStatus } from '@prisma/client';
import type { InterviewReadiness } from '../interview-readiness';

export interface TrainerDashboardSummaryRecord {
  accountStatus: TrainerAccountStatus;
  accountReviewNotes: string | null;
  profileApprovalStatus: ApprovalStatus;
  profileReviewNotes: string | null;
  profileReviewFields: string[];
  isPublished: boolean;
  profileCompletionPct: number;
  city: string | null;
  primaryExpertise: string | null;
  totalSkills: number;
  approvedDemos: number;
  pendingDemos: number;
  rejectedDemos: number;
  modesConfigured: boolean;
  onlineEnabled: boolean;
  offlineEnabled: boolean;
  activeOfferingsCount: number;
  activeRulesCount: number;
  upcomingSlotsCount: number;
  profileDetailsComplete: boolean;
  onboardingPopupDone: boolean;
  interviewReadiness: InterviewReadiness;
  expectedFee: number | null;
  expectedCurrency: string;
  preferredModes: string[];
  preferredBatches: string[];
  availableFromMonth: string | null;
  availableToMonth: string | null;
  interviewStatus?: string;
  interviewerName?: string | null;
  interviewScheduledAt?: Date | null;
  interviewCompletedAt?: Date | null;
  interviewResult?: string | null;
  interviewNotes?: string | null;
  isReadyForPublish?: boolean;
}

export interface SaveTrainerOnboardingPreferencesInput {
  expectedFee: number;
  expectedCurrency: string;
  preferredModes: string[];
  preferredBatches: string[];
  availableFromMonth: string;
  availableToMonth: string;
}
