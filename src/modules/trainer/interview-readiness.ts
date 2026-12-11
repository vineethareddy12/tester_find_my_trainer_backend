import { TrainerAccountStatus } from '@prisma/client';

export function interviewReadiness(t: {
  onboardingPopupDone: boolean; accountStatus: TrainerAccountStatus; headline: string | null;
  bio: string | null; city: string | null; primaryExpertise: string | null;
  experienceProvided: boolean; totalExperienceYears: unknown;
  user: { fullName: string; email: string; phone: string | null; status: string };
}, totalSkills: number) {
  const phone = (t.user.phone ?? '').replace(/[\s()-]/g, '');
  const years = Number(t.totalExperienceYears);
  const checks = [
    { key: 'submission', label: 'Onboarding submitted', done: t.onboardingPopupDone },
    { key: 'account', label: 'Active trainer account', done: t.user.status === 'ACTIVE' && (t.accountStatus === TrainerAccountStatus.PENDING_APPROVAL || t.accountStatus === TrainerAccountStatus.APPROVED) },
    { key: 'name', label: 'Full name', done: t.user.fullName.trim().length >= 2 },
    { key: 'email', label: 'Email address', done: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.user.email) },
    { key: 'phone', label: 'Phone number', done: /^\+[1-9]\d{7,14}$/.test(phone) || /^[6-9]\d{9}$/.test(phone) },
    { key: 'headline', label: 'Professional headline', done: (t.headline?.trim().length ?? 0) >= 3 },
    { key: 'expertise', label: 'Primary expertise', done: (t.primaryExpertise?.trim().length ?? 0) >= 2 },
    { key: 'city', label: 'City', done: (t.city?.trim().length ?? 0) >= 2 },
    { key: 'bio', label: 'Professional bio (at least 10 characters)', done: (t.bio?.trim().length ?? 0) >= 10 },
    { key: 'experience', label: 'Total experience entered (0 is allowed)', done: t.experienceProvided && Number.isFinite(years) && years >= 0 && years <= 60 },
    { key: 'skills', label: 'At least one teaching skill', done: totalSkills > 0 },
  ];
  return { ready: checks.every((check) => check.done), checks };
}


export type InterviewReadiness = ReturnType<typeof interviewReadiness>;
