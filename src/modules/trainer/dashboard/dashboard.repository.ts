import { ApprovalStatus, SlotStatus } from '@prisma/client';
import { parseUtcDateOnly } from '../../../common/utils/timezone.utils';
import { interviewReadiness } from '../interview-readiness';
import { recalculateProfileCompletion } from '../trainer.shared';
import { TrainerDashboardPrismaModels } from './dashboard.model';
import { SaveTrainerOnboardingPreferencesInput, TrainerDashboardSummaryRecord } from './dashboard.types';

export const trainerDashboardRepository = {
  async findSummaryByUserId(userId: string): Promise<TrainerDashboardSummaryRecord | null> {
    const profile = await TrainerDashboardPrismaModels.trainerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        accountStatus: true,
        accountReviewNotes: true,
        profileApprovalStatus: true,
        profileReviewNotes: true,
        profileReviewFields: true,
        isPublished: true,
        profileCompletionPct: true,
        city: true,
        country: true,
        headline: true,
        bio: true,
        photoUrl: true,
        languages: true,
        primaryExpertise: true,
        totalExperienceYears: true,
        experienceProvided: true,
        user: { select: { fullName: true, email: true, phone: true, status: true } },
        onboardingPopupDone: true,
        expectedFee: true,
        expectedCurrency: true,
        preferredModes: true,
        preferredBatches: true,
        availableFromMonth: true,
        availableToMonth: true,
        interviewStatus: true,
        interviewerName: true,
        interviewScheduledAt: true,
        interviewCompletedAt: true,
        interviewResult: true,
        interviewNotes: true,
        isReadyForPublish: true,
        _count: {
          select: { experiences: true, certifications: true, documents: true },
        },
      },
    });
    if (!profile) return null;

    const todayDate = parseUtcDateOnly(new Date().toISOString().slice(0, 10));
    const [
      profileCompletionPct,
      totalSkills,
      approvedDemos,
      pendingDemos,
      rejectedDemos,
      modeSetting,
      activeOfferingsCount,
      activeRulesCount,
      upcomingSlotsCount,
    ] = await Promise.all([
      recalculateProfileCompletion(profile.id),
      TrainerDashboardPrismaModels.trainerSkill.count({ where: { trainerProfileId: profile.id } }),
      TrainerDashboardPrismaModels.skillDemoVideo.count({
        where: { trainerSkill: { trainerProfileId: profile.id }, reviewStatus: ApprovalStatus.APPROVED },
      }),
      TrainerDashboardPrismaModels.skillDemoVideo.count({
        where: {
          trainerSkill: { trainerProfileId: profile.id },
          reviewStatus: ApprovalStatus.PENDING,
          OR: [{ videoUrl: { not: '' } }, { pendingVersionId: { not: null } }],
        },
      }),
      TrainerDashboardPrismaModels.skillDemoVideo.count({
        where: { trainerSkill: { trainerProfileId: profile.id }, reviewStatus: ApprovalStatus.REJECTED },
      }),
      TrainerDashboardPrismaModels.trainerModeSetting.findUnique({
        where: { trainerProfileId: profile.id },
        select: { onlineEnabled: true, offlineEnabled: true },
      }),
      TrainerDashboardPrismaModels.trainingOffering.count({
        where: { trainerProfileId: profile.id, isActive: true },
      }),
      TrainerDashboardPrismaModels.trainerAvailability.count({
        where: { trainerProfileId: profile.id, isActive: true },
      }),
      TrainerDashboardPrismaModels.availabilitySlot.count({
        where: {
          trainerProfileId: profile.id,
          status: SlotStatus.AVAILABLE,
          slotDate: { gte: todayDate },
        },
      }),
    ]);

    const profileDetailsComplete = Boolean(
      profile.photoUrl &&
        profile.headline &&
        profile.headline.trim().length >= 5 &&
        profile.bio &&
        profile.bio.trim().length >= 20 &&
        profile.city &&
        profile.country &&
        profile.languages.length > 0 &&
        profile._count.experiences > 0 &&
        (profile._count.certifications > 0 || profile._count.documents > 0),
    );

    return {
      accountStatus: profile.accountStatus,
      accountReviewNotes: profile.accountReviewNotes,
      profileApprovalStatus: profile.profileApprovalStatus,
      profileReviewNotes: profile.profileReviewNotes,
      profileReviewFields: profile.profileReviewFields,
      isPublished: profile.isPublished,
      profileCompletionPct,
      city: profile.city,
      primaryExpertise: profile.primaryExpertise,
      totalSkills,
      approvedDemos,
      pendingDemos,
      rejectedDemos,
      modesConfigured: Boolean(modeSetting),
      onlineEnabled: modeSetting?.onlineEnabled ?? false,
      offlineEnabled: modeSetting?.offlineEnabled ?? false,
      activeOfferingsCount,
      activeRulesCount,
      upcomingSlotsCount,
      profileDetailsComplete,
      onboardingPopupDone: profile.onboardingPopupDone,
      interviewReadiness: interviewReadiness(profile, totalSkills),
      expectedFee: profile.expectedFee !== null ? Number(profile.expectedFee) : null,
      expectedCurrency: profile.expectedCurrency,
      preferredModes: profile.preferredModes,
      preferredBatches: profile.preferredBatches,
      availableFromMonth: profile.availableFromMonth,
      availableToMonth: profile.availableToMonth,
      interviewStatus: profile.interviewStatus,
      interviewerName: profile.interviewerName,
      interviewScheduledAt: profile.interviewScheduledAt,
      interviewCompletedAt: profile.interviewCompletedAt,
      interviewResult: profile.interviewResult,
      interviewNotes: profile.interviewNotes,
      isReadyForPublish: profile.isReadyForPublish,
    };
  },

  async saveOnboardingPreferences(userId: string, input: SaveTrainerOnboardingPreferencesInput) {
    return TrainerDashboardPrismaModels.trainerProfile.update({
      where: { userId },
      data: {
        expectedFee: input.expectedFee,
        expectedCurrency: input.expectedCurrency,
        preferredModes: input.preferredModes,
        preferredBatches: input.preferredBatches,
        availableFromMonth: input.availableFromMonth,
        availableToMonth: input.availableToMonth,
        onboardingPopupDone: true,
      },
      select: {
        onboardingPopupDone: true,
        expectedFee: true,
        expectedCurrency: true,
        preferredModes: true,
        preferredBatches: true,
        availableFromMonth: true,
        availableToMonth: true,
      },
    });
  },
};
