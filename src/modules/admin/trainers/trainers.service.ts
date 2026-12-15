import { ApprovalStatus, NotificationType, TrainerAccountStatus } from '@prisma/client';
import { BadRequestError, NotFoundError } from '../../../common/errors';
import { env } from '../../../config/env';
import { emailService } from '../../../integrations/email/email.service';
import { notificationsService } from '../../notifications/notifications.service';
import { computeTrainerOnboardingProgress, recalculateProfileCompletion } from '../../trainer/trainer.shared';
import { adminTrainersRepository } from './trainers.repository';

import { TRAINER_INVITE_PENDING_HASH } from '../../auth/auth.constants';
import { interviewReadiness } from '../../trainer/interview-readiness';

export const adminTrainersService = {
  async listTrainers(filter: {
    page: number;
    limit: number;
    search?: string;
    accountStatus?: TrainerAccountStatus;
    profileApprovalStatus?: ApprovalStatus;
    isPublished?: boolean;
  }) {
    const { items, total } = await adminTrainersRepository.findMany(filter);
    return {
      items: items.map((t) => {
        const allDemos = t.skills.flatMap((s) => s.demoVideos);
        const onboardingProgress = computeTrainerOnboardingProgress({
          photoUrl: t.photoUrl,
          headline: t.headline,
          bio: t.bio,
          city: t.city,
          country: t.country,
          languages: t.languages,
          experiencesCount: t._count.experiences,
          credentialsCount: t._count.certifications + t._count.documents,
          skillsCount: t._count.skills,
          hasAnyDemo: allDemos.some((d) => d.reviewStatus !== ApprovalStatus.REJECTED),
          hasApprovedDemo: allDemos.some((d) => d.reviewStatus === ApprovalStatus.APPROVED),
          modesConfigured: Boolean(t.modeSetting),
          activeOfferingsCount: t.offerings.length,
          activeRulesCount: t.availabilityRules.length,
        });
        return {
          id: t.id,
          userId: t.userId,
          fullName: t.user.fullName,
          email: t.user.email,
          phone: t.user.phone,
          headline: t.headline,
          primaryExpertise: t.primaryExpertise,
          city: t.city,
          accountStatus: t.accountStatus,
          profileApprovalStatus: t.profileApprovalStatus,
          isPublished: t.isPublished,
          profileCompletionPct: t.profileCompletionPct,
          skillsCount: t._count.skills,
          approvedDemosCount: allDemos.filter((d) => d.reviewStatus === ApprovalStatus.APPROVED).length,
          pendingDemosCount: allDemos.filter((d) => d.reviewStatus === ApprovalStatus.PENDING).length,
          onboardingProgress,
          createdAt: t.createdAt.toISOString(),
        };
      }),
      total,
    };
  },

  async getTrainerDetail(id: string) {
    const t = await adminTrainersRepository.findDetailById(id);
    if (!t) throw new NotFoundError('Trainer not found');

    const latestPct = await recalculateProfileCompletion(t.id);
    const allDemos = t.skills.flatMap((s) => s.demoVideos).filter((d) => d.videoUrl || d.pendingVersionId || d.activeVersionId);
    const onboardingProgress = computeTrainerOnboardingProgress({
      photoUrl: t.photoUrl,
      headline: t.headline,
      bio: t.bio,
      city: t.city,
      country: t.country,
      languages: t.languages,
      experiencesCount: t.experiences.length,
      credentialsCount: t.certifications.length + t.documents.length,
      skillsCount: t.skills.length,
      hasAnyDemo: allDemos.some((d) => d.reviewStatus !== ApprovalStatus.REJECTED),
      hasApprovedDemo: allDemos.some((d) => d.reviewStatus === ApprovalStatus.APPROVED),
      modesConfigured: Boolean(t.modeSetting),
      activeOfferingsCount: t.offerings.filter((o) => o.isActive).length,
      activeRulesCount: t.availabilityRules.filter((r) => r.isActive).length,
    });

    return {
      id: t.id,
      userId: t.userId,
      fullName: t.user.fullName,
      email: t.user.email,
      phone: t.user.phone,
      userStatus: t.user.status,
      trainerInvite: t.user.status === 'PENDING_VERIFICATION' && t.user.passwordHash === TRAINER_INVITE_PENDING_HASH
        ? { expiresAt: t.user.verificationExpiresAt?.toISOString() ?? null }
        : null,
      headline: t.headline,
      bio: t.bio,
      primaryExpertise: t.primaryExpertise,
      totalExperienceYears: Number(t.totalExperienceYears),
      experienceProvided: t.experienceProvided,
      photoUrl: t.photoUrl,
      city: t.city,
      state: t.state,
      country: t.country,
      languages: t.languages,
      accountStatus: t.accountStatus,
      accountReviewNotes: t.accountReviewNotes,
      profileApprovalStatus: t.profileApprovalStatus,
      profileReviewNotes: t.profileReviewNotes,
      profileReviewFields: t.profileReviewFields,
      isPublished: t.isPublished,
      publishedAt: t.publishedAt ? t.publishedAt.toISOString() : null,
      profileCompletionPct: latestPct,
      onboardingProgress,
      interviewReadiness: interviewReadiness(t, t.skills.length),
      expectedFee: t.expectedFee,
      expectedCurrency: t.expectedCurrency,
      preferredModes: t.preferredModes,
      preferredBatches: t.preferredBatches,
      availableFromMonth: t.availableFromMonth,
      availableToMonth: t.availableToMonth,
      interviewStatus: t.interviewStatus,
      interviewerName: t.interviewerName,
      interviewScheduledAt: t.interviewScheduledAt,
      interviewCompletedAt: t.interviewCompletedAt,
      interviewResult: t.interviewResult,
      interviewNotes: t.interviewNotes,
      isReadyForPublish: t.isReadyForPublish,
      modeSetting: t.modeSetting,
      offerings: t.offerings.map((o) => ({
        id: o.id,
        title: o.title,
        skillName: o.trainerSkill.skill.name,
        trainingMode: o.trainingMode,
        trainingType: o.trainingType,
        price: Number(o.price),
        currency: o.currency,
        minBatchSize: o.minBatchSize,
        maxBatchSize: o.maxBatchSize,
        totalSessions: o.totalSessions,
        isActive: o.isActive,
      })),
      availabilityRules: t.availabilityRules.map((r) => ({
        id: r.id,
        skillName: r.trainerSkill.skill.name,
        offeringTitle: r.trainingOffering?.title ?? null,
        trainingMode: r.trainingMode,
        daysOfWeek: r.daysOfWeek,
        startTime: r.startTime,
        endTime: r.endTime,
        timeZone: r.timeZone,
        capacity: r.capacity,
        isActive: r.isActive,
      })),
      createdAt: t.createdAt.toISOString(),
      experiences: t.experiences,
      certifications: t.certifications,
      documents: t.documents,
      skills: t.skills.map((s) => ({
        id: s.id,
        skillName: s.skill.name,
        categoryName: s.skill.category.name,
        proficiencyLevel: s.proficiencyLevel,
        yearsExperience: Number(s.yearsExperience),
        description: s.description,
        demoVideos: s.demoVideos.map(({ versions, ...demo }) => {
          const version = versions.find((v) => v.id === (demo.pendingVersionId ?? demo.activeVersionId));
          return {
            ...demo,
            mediaManaged: Boolean(demo.activeVersionId || demo.pendingVersionId || !demo.videoUrl),
            processingStatus: version?.status ?? (demo.videoUrl ? 'READY' : 'DRAFT'),
            pendingReviewStatus: demo.pendingVersionId ? version?.reviewStatus ?? null : null,
          };
        }),
      })),
    };
  },

  async decideAccount(
    id: string,
    decision: TrainerAccountStatus,
    notes: string | undefined,
    adminUserId: string,
  ) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');

    const updated = await adminTrainersRepository.updateAccountDecision(
      id,
      decision,
      notes,
      adminUserId,
    );

    await emailService.send({
      to: trainer.user.email,
      subject: `${env.APP_NAME} — Trainer Account Status: ${decision.replace(/_/g, ' ')}`,
      html: `<p>Hello ${trainer.user.fullName},</p><p>Your trainer account status is now <strong>${decision}</strong>.</p>${notes ? `<p>Admin notes: ${notes}</p>` : ''}`,
      text: `Hello ${trainer.user.fullName}, your trainer account status is now ${decision}. ${notes ? `Notes: ${notes}` : ''}`,
    });

    await notificationsService.notifyUser({
      userId: trainer.userId,
      type: NotificationType.GENERAL,
      title: `Trainer Account Status: ${decision.replace(/_/g, ' ')}`,
      message: `Your trainer account status is now ${decision}.${notes ? ` Notes: ${notes}` : ''}`,
      link: '/trainer/dashboard',
      sendEmail: false,
    });

    return updated;
  },

  async decideProfile(
    id: string,
    decision: ApprovalStatus,
    notes: string | undefined,
    adminUserId: string,
    fields: string[] = [],
  ) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');

    if (decision === ApprovalStatus.APPROVED && trainer.accountStatus !== TrainerAccountStatus.APPROVED) {
      throw new BadRequestError('Trainer account must be approved before approving the profile');
    }

    if (decision === ApprovalStatus.APPROVED && !trainer.isPublished && (trainer.interviewStatus !== 'COMPLETED' || trainer.interviewResult !== 'PASSED')) {
      throw new BadRequestError('Record a passed interview before approving the profile.');
    }

    const updated = await adminTrainersRepository.updateProfileDecision(
      id,
      decision,
      notes,
      adminUserId,
      decision === ApprovalStatus.REJECTED ? [...new Set(fields)] : [],
    );

    await emailService.send({
      to: trainer.user.email,
      subject: `${env.APP_NAME} — Profile Verification: ${decision}`,
      html: `<p>Hello ${trainer.user.fullName},</p><p>Your trainer profile verification status is now <strong>${decision}</strong>.</p>${notes ? `<p>Admin notes: ${notes}</p>` : ''}`,
      text: `Hello ${trainer.user.fullName}, your trainer profile verification is ${decision}. ${notes ? `Notes: ${notes}` : ''}`,
    });

    await notificationsService.notifyUser({
      userId: trainer.userId,
      type: NotificationType.GENERAL,
      title: `Profile Verification: ${decision}`,
      message: `Your trainer profile verification status is now ${decision}.${notes ? ` Notes: ${notes}` : ''}`,
      link: '/trainer/dashboard',
      sendEmail: false,
    });

    return updated;
  },

  async setPublishState(id: string, isPublished: boolean, adminUserId: string) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');

    if (isPublished) {
      const requireDemoSetting = await adminTrainersRepository.getSetting(
        'trainer.require_approved_demo_to_publish',
      );
      const rawDemoVal = requireDemoSetting?.value as boolean | { enabled?: boolean; value?: boolean; isEnabled?: boolean; active?: boolean } | null;
      const requireDemo =
        typeof rawDemoVal === 'boolean'
          ? rawDemoVal
          : (rawDemoVal?.enabled ?? rawDemoVal?.value ?? rawDemoVal?.isEnabled ?? rawDemoVal?.active ?? true);
      const hasApprovedDemo = trainer.skills.some((s) =>
        s.demoVideos.some((d) => d.reviewStatus === ApprovalStatus.APPROVED),
      );

      const pendingChecklist: string[] = [];
      if (!trainer.isPublished) {
        if (trainer.user.status !== 'ACTIVE' || !trainer.user.emailVerifiedAt) pendingChecklist.push('Active account and verified email');
        if (!interviewReadiness(trainer, trainer.skills.length).ready) pendingChecklist.push('Required onboarding profile and skills');
      }
      if (!trainer.isPublished && (trainer.interviewStatus !== 'COMPLETED' || trainer.interviewResult !== 'PASSED')) {
        pendingChecklist.push('Passed Interview');
      }
      if (trainer.accountStatus !== TrainerAccountStatus.APPROVED) {
        pendingChecklist.push('Stage 1 Account Approval');
      }
      if (trainer.profileApprovalStatus !== ApprovalStatus.APPROVED) {
        pendingChecklist.push('Stage 2 Profile Verification');
      }
      if (trainer.skills.length === 0) {
        pendingChecklist.push('At least 1 Skill added');
      }
      if (!trainer.user.phone || !/^\d{10}$/.test(trainer.user.phone.trim())) {
        pendingChecklist.push('Valid 10-digit Phone Number');
      }
      if (requireDemo && !hasApprovedDemo) {
        pendingChecklist.push('At least 1 Admin-Approved Skill Demo');
      }

      if (pendingChecklist.length > 0) {
        throw new BadRequestError(
          `Cannot publish trainer yet. Pending items: ${pendingChecklist.join(', ')}`,
        );
      }
    }

    return adminTrainersRepository.updatePublishStatus(id, isPublished, adminUserId);
  },

  async setSuspendState(
    id: string,
    suspend: boolean,
    notes: string | undefined,
    adminUserId: string,
  ) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');
    return adminTrainersRepository.updateSuspendStatus(id, suspend, notes, adminUserId);
  },

  async reviewDemoVideo(
    demoId: string,
    decision: ApprovalStatus,
    notes: string | undefined,
    adminUserId: string,
    versionId?: string,
  ) {
    const demo = await adminTrainersRepository.findDemoById(demoId);
    if (!demo) throw new NotFoundError('Demo video not found');

    const updated = await adminTrainersRepository.reviewDemo(demoId, decision, notes, adminUserId, versionId);
    await recalculateProfileCompletion(demo.trainerSkill.trainerProfileId);

    await emailService.send({
      to: demo.trainerSkill.trainerProfile.user.email,
      subject: `${env.APP_NAME} — Skill Demo Review (${demo.trainerSkill.skill.name}): ${decision}`,
      html: `<p>Hello ${demo.trainerSkill.trainerProfile.user.fullName},</p><p>Your demo video for <strong>${demo.trainerSkill.skill.name}</strong> has been marked <strong>${decision}</strong>.</p>${notes ? `<p>Feedback: ${notes}</p>` : ''}`,
      text: `Your demo video for ${demo.trainerSkill.skill.name} is ${decision}. ${notes ? `Feedback: ${notes}` : ''}`,
    });

    await notificationsService.notifyUser({
      userId: demo.trainerSkill.trainerProfile.userId,
      type: NotificationType.GENERAL,
      title: `Skill Demo Review (${demo.trainerSkill.skill.name}): ${decision}`,
      message: `Your demo video for ${demo.trainerSkill.skill.name} has been marked ${decision}.${notes ? ` Feedback: ${notes}` : ''}`,
      link: '/trainer/demos',
      sendEmail: false,
    });

    return updated;
  },

  async scheduleInterview(
    id: string,
    interviewerName: string,
    interviewScheduledAt: string,
    interviewNotes: string | undefined,
    adminUserId: string,
  ) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');

    const scheduledAt = new Date(interviewScheduledAt);
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestError('Choose a future interview date and time.');
    }
    const readiness = interviewReadiness(trainer, trainer.skills.length);
    if (!readiness.ready) {
      throw new BadRequestError('Not ready for interview. Missing: ' + readiness.checks.filter((check) => !check.done).map((check) => check.label).join('; '));
    }
    if (trainer.interviewStatus === 'COMPLETED' && trainer.interviewResult !== 'ON_HOLD') {
      throw new BadRequestError('This interview already has a final result.');
    }
    const updated = await adminTrainersRepository.scheduleInterview(
      id,
      interviewerName,
      scheduledAt,
      interviewNotes,
      adminUserId,
    );
    await recalculateProfileCompletion(id);

    const isReschedule = trainer.interviewStatus === 'SCHEDULED';
    const formattedDate = scheduledAt.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    });
    const title = isReschedule ? 'Trainer Interview Rescheduled' : 'Trainer Interview Scheduled';
    const message = `Your interview with ${interviewerName} is ${isReschedule ? 'rescheduled' : 'scheduled'} for ${formattedDate} (Asia/Kolkata).${interviewNotes ? ` Notes: ${interviewNotes}` : ''}`;

    await emailService.send({
      to: trainer.user.email,
      subject: `${env.APP_NAME} — ${title}`,
      html: `<p>Hello ${trainer.user.fullName},</p><p>${message}</p>`,
      text: `Hello ${trainer.user.fullName}, ${message}`,
    });

    await notificationsService.notifyUser({
      userId: trainer.userId,
      type: NotificationType.GENERAL,
      title,
      message,
      link: '/trainer/dashboard',
      sendEmail: false,
    });

    return updated;
  },

  async completeInterview(
    id: string,
    result: 'PASSED' | 'FAILED' | 'ON_HOLD',
    interviewNotes: string | undefined,
    adminUserId: string,
  ) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');
    if (trainer.interviewStatus !== 'SCHEDULED' || !trainer.interviewScheduledAt) {
      throw new BadRequestError('Please schedule an interview before marking it completed.');
    }

    if (trainer.interviewScheduledAt.getTime() > Date.now()) {
      throw new BadRequestError('The result can only be recorded once the scheduled time has started.');
    }
    const updated = await adminTrainersRepository.completeInterview(
      id,
      result,
      interviewNotes,
      adminUserId,
    );
    await recalculateProfileCompletion(id);

    await notificationsService.notifyUser({
      userId: trainer.userId,
      type: NotificationType.GENERAL,
      title: `Interview Result: ${result.replace(/_/g, ' ')}`,
      message: `Your trainer interview has been marked ${result.replace(/_/g, ' ')}.${interviewNotes ? ` Notes: ${interviewNotes}` : ''}`,
      link: '/trainer/dashboard',
      email: trainer.user.email,
      emailSubject: `${env.APP_NAME} — Trainer Interview Result: ${result.replace(/_/g, ' ')}`,
      sendEmail: true,
    });

    return updated;
  },

  async markReadyForPublish(id: string, notes: string | undefined, adminUserId: string) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');

    if (trainer.interviewStatus !== 'COMPLETED' || trainer.interviewResult !== 'PASSED' ||
      trainer.accountStatus !== TrainerAccountStatus.APPROVED || trainer.profileApprovalStatus !== ApprovalStatus.APPROVED) {
      throw new BadRequestError('Mark Ready requires a passed interview and both account and profile approvals.');
    }
    const updated = await adminTrainersRepository.markReadyForPublish(id, notes, adminUserId);
    await recalculateProfileCompletion(id);

    await notificationsService.notifyUser({
      userId: trainer.userId,
      type: NotificationType.GENERAL,
      title: 'Profile Ready for Publishing',
      message: `Your trainer profile is now marked ready for publishing.${notes ? ` Notes: ${notes}` : ''}`,
      link: '/trainer/dashboard',
      email: trainer.user.email,
      emailSubject: `${env.APP_NAME} — Profile Ready for Publishing`,
      sendEmail: true,
    });

    return updated;
  },

  async deleteTrainer(id: string, adminUserId: string) {
    const trainer = await adminTrainersRepository.findByIdBasic(id);
    if (!trainer) throw new NotFoundError('Trainer not found');

    return adminTrainersRepository.deleteTrainerPermanently(trainer.userId, id, adminUserId);
  },

  async listInterviews(filters: {
    page: number;
    limit: number;
    status?: string;
    result?: string;
    date?: string;
    search?: string;
  }) {
    return adminTrainersRepository.listInterviews(filters);
  },
};
