import { ApprovalStatus, TrainerAccountStatus } from '@prisma/client';
import { ForbiddenError, NotFoundError } from '../../common/errors';
import { prisma } from '../../config/database';

export async function getTrainerProfileOrThrow(userId: string) {
  const profile = await prisma.trainerProfile.findUnique({ where: { userId } });
  if (!profile) {
    throw new NotFoundError('Trainer profile not found');
  }
  return profile;
}

export function requireApprovedTrainerAccount(accountStatus: TrainerAccountStatus): void {
  if (accountStatus !== TrainerAccountStatus.APPROVED) {
    throw new ForbiddenError(
      'Your trainer account must be approved by an administrator before performing this action',
    );
  }
}

export function requireEditableTrainerAccount(accountStatus: TrainerAccountStatus): void {
  if (
    accountStatus !== TrainerAccountStatus.APPROVED &&
    accountStatus !== TrainerAccountStatus.PENDING_APPROVAL &&
    accountStatus !== TrainerAccountStatus.MORE_INFO_REQUIRED
  ) {
    throw new ForbiddenError(
      'Your trainer account cannot edit profile details in its current status',
    );
  }
}

export interface TrainerOnboardingProgress {
  profileDetailsDone: boolean;
  skillsDone: boolean;
  demoUploadedDone: boolean;
  demoApprovedDone: boolean;
  modesDone: boolean;
  offeringsDone: boolean;
  availabilityDone: boolean;
  completedStepsCount: number;
  totalStepsCount: number;
  nextPendingStep: string;
}

export function computeTrainerOnboardingProgress(input: {
  photoUrl: string | null;
  headline: string | null;
  bio: string | null;
  city: string | null;
  country: string | null;
  languages: string[];
  experiencesCount: number;
  credentialsCount: number;
  skillsCount: number;
  hasAnyDemo: boolean;
  hasApprovedDemo: boolean;
  modesConfigured: boolean;
  activeOfferingsCount: number;
  activeRulesCount: number;
}): TrainerOnboardingProgress {
  const profileDetailsDone = Boolean(
    input.photoUrl &&
      input.headline &&
      input.headline.trim().length >= 5 &&
      input.bio &&
      input.bio.trim().length >= 20 &&
      input.city &&
      input.country &&
      input.languages.length > 0 &&
      input.experiencesCount > 0 &&
      input.credentialsCount > 0,
  );
  const skillsDone = input.skillsCount > 0;
  const demoUploadedDone = input.hasAnyDemo;
  const demoApprovedDone = input.hasApprovedDemo;
  const modesDone = input.modesConfigured;
  const offeringsDone = input.activeOfferingsCount > 0;
  const availabilityDone = input.activeRulesCount > 0;

  const steps = [
    profileDetailsDone,
    skillsDone,
    demoUploadedDone,
    modesDone,
    demoApprovedDone,
  ];
  const completedStepsCount = steps.filter(Boolean).length;

  let nextPendingStep = 'All Onboarding Steps Completed';
  if (!profileDetailsDone) nextPendingStep = 'Complete Profile, Experience & Docs';
  else if (!skillsDone) nextPendingStep = 'Add Teaching Skills';
  else if (!demoUploadedDone) nextPendingStep = 'Upload Skill Demo Video';
  else if (!modesDone) nextPendingStep = 'Configure Delivery Modes';
  else if (!demoApprovedDone) nextPendingStep = 'Awaiting Admin Demo Approval';

  return {
    profileDetailsDone,
    skillsDone,
    demoUploadedDone,
    demoApprovedDone,
    modesDone,
    offeringsDone,
    availabilityDone,
    completedStepsCount,
    totalStepsCount: steps.length,
    nextPendingStep,
  };
}

export async function recalculateProfileCompletion(trainerProfileId: string): Promise<number> {
  const profile = await prisma.trainerProfile.findUnique({
    where: { id: trainerProfileId },
    include: {
      experiences: { select: { id: true } },
      certifications: { select: { id: true } },
      documents: { select: { id: true } },
      skills: {
        include: {
          demoVideos: { where: { reviewStatus: ApprovalStatus.APPROVED }, select: { id: true } },
        },
      },
      modeSetting: { select: { id: true } },
      offerings: { where: { isActive: true }, select: { id: true } },
      availabilityRules: { where: { isActive: true }, select: { id: true } },
    },
  });

  if (!profile) return 0;
  if (profile.isReadyForPublish) {
    await prisma.trainerProfile.update({
      where: { id: trainerProfileId },
      data: { profileCompletionPct: 100 },
    });
    return 100;
  }

  let pct = 0;
  // Profile basics, bio, location, experience & credentials (up to 35%)
  if (profile.photoUrl) pct += 5;
  if (profile.headline && profile.headline.trim().length >= 3) pct += 5;
  if (profile.bio && profile.bio.trim().length >= 10) pct += 10;
  if (profile.city) pct += 5;
  if (profile.experiences.length > 0) pct += 5;
  if (profile.certifications.length > 0 || profile.documents.length > 0) pct += 5;

  // Skills & onboarding preferences (up to 25%)
  if (profile.skills.length > 0) pct += 15;
  if (profile.onboardingPopupDone) pct += 10;

  // Interview & Demo progress (up to 40%, capped at 95% until Admin marks Ready)
  if (profile.interviewStatus === 'SCHEDULED' || profile.interviewStatus === 'COMPLETED') pct += 10;
  if (profile.interviewResult === 'PASSED') pct += 15;
  const hasApprovedDemo = profile.skills.some((s) => s.demoVideos.length > 0);
  if (hasApprovedDemo) pct += 15;

  pct = Math.min(pct, 95);

  await prisma.trainerProfile.update({
    where: { id: trainerProfileId },
    data: { profileCompletionPct: pct },
  });

  return pct;
}
