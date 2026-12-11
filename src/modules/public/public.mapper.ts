import {
  ApprovalStatus,
  Skill,
  SkillCategory,
  SkillDemoVideo,
  TrainerCertification,
  TrainerExperience,
  TrainerModeSetting,
  TrainerProfile,
  TrainerReview,
  TrainerSkill,
  TrainingMode,
  TrainingOffering,
  TrainingType,
} from '@prisma/client';
import { formatUtcDateOnly, getTimeZoneShortLabel } from '../../common/utils/timezone.utils';
import {
  PublicDemoItemDto,
  PublicSkillCategoryDto,
  PublicTrainerCardDto,
  PublicTrainerDetailDto,
} from './public.dto';

export type PublicTrainerSummaryRecord = TrainerProfile & {
  user: { fullName: string };
  modeSetting: TrainerModeSetting | null;
  skills: Array<
    TrainerSkill & {
      skill: Skill & { category: SkillCategory };
      demoVideos: SkillDemoVideo[];
    }
  >;
  offerings: Array<
    TrainingOffering & {
      trainerSkill: TrainerSkill & { skill: Skill };
    }
  >;
  reviews: Array<Pick<TrainerReview, 'rating'>>;
};

export type PublicTrainerDetailRecord = TrainerProfile & {
  user: { fullName: string };
  modeSetting: TrainerModeSetting | null;
  experiences: TrainerExperience[];
  certifications: TrainerCertification[];
  skills: Array<
    TrainerSkill & {
      skill: Skill & { category: SkillCategory };
      demoVideos: SkillDemoVideo[];
    }
  >;
  offerings: Array<
    TrainingOffering & {
      trainerSkill: TrainerSkill & { skill: Skill };
    }
  >;
  reviews: Array<Pick<TrainerReview, 'id' | 'rating' | 'title' | 'comment' | 'createdAt'>>;
};

export type PublicDemoRecord = SkillDemoVideo & {
  trainerSkill: TrainerSkill & {
    skill: Skill & { category: SkillCategory };
    trainerProfile: TrainerProfile & {
      user: { fullName: string };
    };
  };
};

export function toPublicTrainerCardDto(record: PublicTrainerSummaryRecord): PublicTrainerCardDto {
  const modeSet = new Set<TrainingMode>();
  if (record.modeSetting?.onlineEnabled) modeSet.add(TrainingMode.ONLINE);
  if (record.modeSetting?.offlineEnabled) modeSet.add(TrainingMode.OFFLINE);
  for (const off of record.offerings) {
    modeSet.add(off.trainingMode);
  }

  const typeSet = new Set<TrainingType>();
  for (const off of record.offerings) {
    typeSet.add(off.trainingType);
  }

  const quote = record.offerings
    .filter((o) => o.adminDisplayPrice !== null && Number.isFinite(Number(o.adminDisplayPrice)))
    .sort((a, b) => Number(a.adminDisplayPrice) - Number(b.adminDisplayPrice))[0];
  const startingPrice = quote ? Number(quote.adminDisplayPrice) : null;
  const currency = quote?.currency ?? 'INR';

  const minCapList = record.offerings.map((o) => o.minBatchSize);
  const maxCapList = record.offerings.map((o) => o.maxBatchSize);

  const approvedDemoTotal = record.skills.reduce(
    (sum, s) => sum + s.demoVideos.filter((d) => d.reviewStatus === ApprovalStatus.APPROVED).length,
    0,
  );

  const reviewCount = record.reviews.length;
  const rating =
    reviewCount > 0
      ? Number((record.reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1))
      : null;

  const offlineCities = record.modeSetting?.offlineCities?.length
    ? record.modeSetting.offlineCities
    : record.modeSetting?.offlineCity
      ? [record.modeSetting.offlineCity]
      : record.city
        ? [record.city]
        : [];

  return {
    id: record.id,
    fullName: record.user.fullName,
    headline: record.headline,
    primaryExpertise: record.primaryExpertise,
    photoUrl: record.photoUrl,
    experienceYears: Number(record.totalExperienceYears),
    city: record.city,
    state: record.state,
    country: record.country,
    languages: record.languages,
    modes: Array.from(modeSet),
    trainingTypes: Array.from(typeSet),
    offlineCities,
    preferredLocations: record.modeSetting?.preferredLocations ?? [],
    skills: record.skills.map((ts) => ({
      id: ts.id,
      skillId: ts.skillId,
      name: ts.skill.name,
      categoryId: ts.skill.categoryId,
      categoryName: ts.skill.category.name,
      proficiencyLevel: ts.proficiencyLevel,
      yearsOfExperience: Number(ts.yearsExperience),
      approvedDemoCount: ts.demoVideos.filter((d) => d.reviewStatus === ApprovalStatus.APPROVED).length,
    })),
    startingPrice,
    currency,
    rating,
    reviewCount,
    hasApprovedDemo: approvedDemoTotal > 0,
    approvedDemoCount: approvedDemoTotal,
    minCapacity: minCapList.length > 0 ? Math.min(...minCapList) : null,
    maxCapacity: maxCapList.length > 0 ? Math.max(...maxCapList) : null,
  };
}

export function toPublicTrainerDetailDto(record: PublicTrainerDetailRecord): PublicTrainerDetailDto {
  const card = toPublicTrainerCardDto(record);

  const approvedDemoSkillIds = new Set<string>();
  const approvedDemos: PublicDemoItemDto[] = [];
  for (const ts of record.skills) {
    for (const demo of ts.demoVideos) {
      if (demo.reviewStatus !== ApprovalStatus.APPROVED) continue;
      approvedDemoSkillIds.add(ts.id);
      approvedDemos.push({
        id: demo.id,
        title: demo.title,
        description: demo.description,
        videoUrl: demo.activeVersionId ? '' : demo.videoUrl,
        mediaManaged: Boolean(demo.activeVersionId),
        durationSeconds: demo.durationSeconds,
        skillId: ts.skillId,
        skillName: ts.skill.name,
        categoryId: ts.skill.categoryId,
        categoryName: ts.skill.category.name,
        trainerId: record.id,
        trainerName: record.user.fullName,
        trainerHeadline: record.headline,
        trainerPhotoUrl: record.photoUrl,
        createdAt: demo.createdAt.toISOString(),
      });
    }
  }

  const primaryTz = record.modeSetting?.primaryTimeZone || 'Asia/Kolkata';

  return {
    ...card,
    bio: record.bio,
    onlinePlatforms: record.modeSetting?.onlinePlatforms ?? [],
    primaryTimeZone: primaryTz,
    primaryTimeZoneShort: getTimeZoneShortLabel(primaryTz),
    travelAvailable: record.modeSetting?.travelAvailable ?? false,
    maxTravelDistanceKm: record.modeSetting?.maxTravelDistanceKm ?? null,
    experiences: record.experiences.map((exp) => ({
      id: exp.id,
      organization: exp.organization,
      roleTitle: exp.roleTitle,
      startDate: formatUtcDateOnly(exp.startDate),
      endDate: exp.endDate ? formatUtcDateOnly(exp.endDate) : null,
      isCurrent: exp.isCurrent,
      description: exp.description,
    })),
    certifications: record.certifications.map((cert) => ({
      id: cert.id,
      title: cert.title,
      issuingOrganization: cert.issuingBody,
      issueDate: cert.issueDate ? formatUtcDateOnly(cert.issueDate) : null,
      expiryDate: cert.expiryDate ? formatUtcDateOnly(cert.expiryDate) : null,
      credentialId: cert.credentialId,
      credentialUrl: cert.certificateFileUrl,
    })),
    approvedDemos,
    offerings: record.offerings.map((off) => ({
      id: off.id,
      trainerSkillId: off.trainerSkillId,
      skillId: off.trainerSkill.skillId,
      skillName: off.trainerSkill.skill.name,
      trainingMode: off.trainingMode,
      trainingType: off.trainingType,
      title: off.title,
      description: off.description,
      courseDurationValue: off.courseDurationValue,
      courseDurationUnit: off.courseDurationUnit,
      totalSessions: off.totalSessions,
      price: off.adminDisplayPrice !== null ? Number(off.adminDisplayPrice) : null,
      currency: off.currency,
      minBatchSize: off.minBatchSize,
      maxBatchSize: off.maxBatchSize,
      hasApprovedDemo: approvedDemoSkillIds.has(off.trainerSkillId),
    })),
    reviews: record.reviews.map((rev) => ({
      id: rev.id,
      rating: rev.rating,
      title: rev.title,
      comment: rev.comment,
      reviewerName: 'Verified learner',
      createdAt: rev.createdAt.toISOString(),
    })),
  };
}

export function toPublicDemoItemDto(record: PublicDemoRecord): PublicDemoItemDto {
  return {
    id: record.id,
    title: record.title,
    description: record.description,
    videoUrl: record.activeVersionId ? '' : record.videoUrl,
    mediaManaged: Boolean(record.activeVersionId),
    durationSeconds: record.durationSeconds,
    skillId: record.trainerSkill.skillId,
    skillName: record.trainerSkill.skill.name,
    categoryId: record.trainerSkill.skill.categoryId,
    categoryName: record.trainerSkill.skill.category.name,
    trainerId: record.trainerSkill.trainerProfile.id,
    trainerName: record.trainerSkill.trainerProfile.user.fullName,
    trainerHeadline: record.trainerSkill.trainerProfile.headline,
    trainerPhotoUrl: record.trainerSkill.trainerProfile.photoUrl,
    createdAt: record.createdAt.toISOString(),
  };
}

export function toPublicSkillCategoriesDto(
  categories: Array<
    SkillCategory & {
      skills: Array<
        Skill & {
          _count: { trainerSkills: number };
        }
      >;
    }
  >,
): PublicSkillCategoryDto[] {
  return categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description,
    skills: cat.skills.map((sk) => ({
      id: sk.id,
      name: sk.name,
      slug: sk.slug,
      trainerCount: sk._count.trainerSkills,
    })),
  }));
}
