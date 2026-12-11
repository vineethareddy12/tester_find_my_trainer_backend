import { ApprovalStatus, SlotStatus, TrainerAccountStatus, UserStatus } from '@prisma/client';
import { parseUtcDateOnly } from '../../../common/utils/timezone.utils';
import {
  computeTrainerOnboardingProgress,
  recalculateProfileCompletion,
} from '../../trainer/trainer.shared';
import { AdminDashboardPrismaModels } from './dashboard.model';
import { AdminDashboardOverviewRecord } from './dashboard.types';

import { interviewReadiness } from '../../trainer/interview-readiness';

function awaitingInterview(t: { interviewStatus: string; interviewResult: string | null; isPublished: boolean }) {
  return !t.isPublished && (t.interviewStatus === 'NOT_SCHEDULED' ||
    (t.interviewStatus === 'COMPLETED' && t.interviewResult === 'ON_HOLD'));
}

export const adminDashboardRepository = {
  async getOverviewCounts(): Promise<AdminDashboardOverviewRecord> {
    const todayDate = parseUtcDateOnly(new Date().toISOString().slice(0, 10));
    const [
      totalUsers,
      activeUsers,
      totalTrainers,
      publishedTrainers,
      pendingTrainerApprovals,
      pendingDemoReviews,
      totalApplicants,
      recentAuditCount,
      activeOfferingsCount,
      activeSchedulesCount,
      bookableSlotsCount,
      trainers,
      interviewCandidates,
      scheduledInterviewCount,
    ] = await Promise.all([
      AdminDashboardPrismaModels.user.count(),
      AdminDashboardPrismaModels.user.count({ where: { status: UserStatus.ACTIVE } }),
      AdminDashboardPrismaModels.trainerProfile.count(),
      AdminDashboardPrismaModels.trainerProfile.count({
        where: { isPublished: true, accountStatus: TrainerAccountStatus.APPROVED },
      }),
      AdminDashboardPrismaModels.trainerProfile.count({
        where: { accountStatus: TrainerAccountStatus.PENDING_APPROVAL },
      }),
      AdminDashboardPrismaModels.skillDemoVideo.count({
        where: { reviewStatus: ApprovalStatus.PENDING },
      }),
      AdminDashboardPrismaModels.applicantProfile.count(),
      AdminDashboardPrismaModels.adminAuditLog.count(),
      AdminDashboardPrismaModels.trainingOffering.count({ where: { isActive: true } }),
      AdminDashboardPrismaModels.trainerAvailability.count({ where: { isActive: true } }),
      AdminDashboardPrismaModels.availabilitySlot.count({
        where: { status: SlotStatus.AVAILABLE, slotDate: { gte: todayDate } },
      }),
      AdminDashboardPrismaModels.trainerProfile.findMany({
        take: 10,
        orderBy: { updatedAt: 'desc' },
        include: {
          user: { select: { fullName: true, email: true, phone: true, status: true } },
          _count: { select: { experiences: true, certifications: true, documents: true, skills: true } },
          skills: { include: { demoVideos: { select: { reviewStatus: true } } } },
          modeSetting: { select: { id: true } },
          offerings: { where: { isActive: true }, select: { id: true } },
          availabilityRules: { where: { isActive: true }, select: { id: true } },
        },
      }),
      AdminDashboardPrismaModels.trainerProfile.findMany({
        where: {
          isPublished: false,
          onboardingPopupDone: true,
          experienceProvided: true,
          accountStatus: { in: [TrainerAccountStatus.PENDING_APPROVAL, TrainerAccountStatus.APPROVED] },
          user: { status: UserStatus.ACTIVE },
          skills: { some: {} },
          OR: [{ interviewStatus: 'NOT_SCHEDULED' }, { interviewStatus: 'COMPLETED', interviewResult: 'ON_HOLD' }],
        },
        select: {
          onboardingPopupDone: true, experienceProvided: true, accountStatus: true, headline: true,
          city: true, bio: true, primaryExpertise: true, totalExperienceYears: true,
          skills: { select: { id: true }, take: 1 },
          user: { select: { fullName: true, email: true, phone: true, status: true } },
        },
      }),
      AdminDashboardPrismaModels.trainerProfile.count({ where: { interviewStatus: 'SCHEDULED' } }),
    ]);

    const trainerProgressList = await Promise.all(
      trainers.map(async (t) => {
        const allDemos = t.skills.flatMap((s) => s.demoVideos);
        const hasAnyDemo = allDemos.some((d) => d.reviewStatus !== ApprovalStatus.REJECTED);
        const hasApprovedDemo = allDemos.some((d) => d.reviewStatus === ApprovalStatus.APPROVED);
        const pct = await recalculateProfileCompletion(t.id);
        return {
          id: t.id,
          fullName: t.user.fullName,
          email: t.user.email,
          accountStatus: t.accountStatus,
          isPublished: t.isPublished,
          profileCompletionPct: pct,
          onboardingSubmitted: t.onboardingPopupDone,
          readyToInterview: awaitingInterview(t) && interviewReadiness(t, t.skills.length).ready,
          interviewStatus: t.interviewStatus,
          interviewResult: t.interviewResult,
          onboardingProgress: computeTrainerOnboardingProgress({
            photoUrl: t.photoUrl,
            headline: t.headline,
            bio: t.bio,
            city: t.city,
            country: t.country,
            languages: t.languages,
            experiencesCount: t._count.experiences,
            credentialsCount: t._count.certifications + t._count.documents,
            skillsCount: t._count.skills,
            hasAnyDemo,
            hasApprovedDemo,
            modesConfigured: Boolean(t.modeSetting),
            activeOfferingsCount: t.offerings.length,
            activeRulesCount: t.availabilityRules.length,
          }),
        };
      }),
    );

    return {
      totalUsers,
      activeUsers,
      totalTrainers,
      publishedTrainers,
      pendingTrainerApprovals,
      pendingDemoReviews,
      readyForInterviewCount: interviewCandidates.filter((candidate) => interviewReadiness(candidate, candidate.skills.length).ready).length,
      scheduledInterviewCount,
      totalApplicants,
      recentAuditCount,
      activeOfferingsCount,
      activeSchedulesCount,
      bookableSlotsCount,
      trainerProgressList,
    };
  },
};
