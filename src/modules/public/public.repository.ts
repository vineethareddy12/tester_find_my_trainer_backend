import { ApprovalStatus, Prisma, TrainingMode, TrainingType } from '@prisma/client';
import { prisma } from '../../config/database';
import { PUBLISHED_TRAINER_BASE_WHERE } from './public.constants';
import { PublicPrismaModels } from './public.model';
import { ContactInquiryInput, PublicDemosFilter, PublicTrainersFilter } from './public.types';
import { PublicDemoRecord, PublicTrainerDetailRecord, PublicTrainerSummaryRecord } from './public.mapper';

function matchingOfferings(filter: PublicTrainersFilter): Prisma.TrainingOfferingWhereInput {
  const types = filter.applicantType === 'CORPORATE'
    ? [TrainingType.CORPORATE]
    : filter.applicantType === 'INDIVIDUAL'
      ? [TrainingType.ONE_TO_ONE, TrainingType.SMALL_BATCH, TrainingType.GROUP]
      : Object.values(TrainingType);
  return {
    isActive: true,
    trainingType: filter.trainingType ? { in: types.filter((type) => type === filter.trainingType) } : { in: types },
    ...(filter.trainingMode ? { trainingMode: filter.trainingMode } : {}),
    ...(filter.skillId || filter.categoryId ? {
      trainerSkill: {
        ...(filter.skillId ? { skillId: filter.skillId } : {}),
        ...(filter.categoryId ? { skill: { categoryId: filter.categoryId } } : {}),
      },
    } : {}),
    ...(filter.minBatchCapacity !== undefined ? { maxBatchSize: { gte: filter.minBatchCapacity } } : {}),
    // Match what users can see, never the trainer's internal price.
    ...(filter.minPrice !== undefined || filter.maxPrice !== undefined ? {
      currency: 'INR',
      adminDisplayPrice: {
        ...(filter.minPrice !== undefined ? { gte: filter.minPrice } : {}),
        ...(filter.maxPrice !== undefined ? { lte: filter.maxPrice } : {}),
      },
    } : {}),
  };
}

function buildTrainerWhere(filter: PublicTrainersFilter): Prisma.TrainerProfileWhereInput {
  const andConditions: Prisma.TrainerProfileWhereInput[] = [PUBLISHED_TRAINER_BASE_WHERE];

  if (filter.q) {
    const q = filter.q.trim();
    andConditions.push({
      OR: [
        { user: { fullName: { contains: q, mode: 'insensitive' } } },
        { headline: { contains: q, mode: 'insensitive' } },
        { bio: { contains: q, mode: 'insensitive' } },
        { primaryExpertise: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
        { skills: { some: { skill: { name: { contains: q, mode: 'insensitive' } } } } },
        { offerings: { some: { isActive: true, title: { contains: q, mode: 'insensitive' } } } },
      ],
    });
  }

  if (filter.skillId || filter.categoryId || filter.hasApprovedDemo === true) {
    andConditions.push({
      skills: { some: {
        ...(filter.skillId ? { skillId: filter.skillId } : {}),
        ...(filter.categoryId ? { skill: { categoryId: filter.categoryId } } : {}),
        ...(filter.hasApprovedDemo === true ? { demoVideos: { some: { reviewStatus: ApprovalStatus.APPROVED } } } : {}),
      } },
    });
  }

  if (filter.minExperience !== undefined || filter.maxExperience !== undefined) {
    andConditions.push({
      totalExperienceYears: {
        ...(filter.minExperience !== undefined ? { gte: filter.minExperience } : {}),
        ...(filter.maxExperience !== undefined ? { lte: filter.maxExperience } : {}),
      },
    });
  }

  if (filter.trainingMode) {
    andConditions.push({
      OR: [
        { modeSetting: filter.trainingMode === TrainingMode.ONLINE ? { onlineEnabled: true } : { offlineEnabled: true } },
        { offerings: { some: matchingOfferings(filter) } },
      ],
    });
  }

  if (filter.applicantType || filter.trainingType || filter.minBatchCapacity !== undefined ||
      filter.minPrice !== undefined || filter.maxPrice !== undefined) {
    andConditions.push({ offerings: { some: matchingOfferings(filter) } });
  }

  return { AND: andConditions };
}

export const publicRepository = {
  async findPublishedTrainers(filter: PublicTrainersFilter): Promise<PublicTrainerSummaryRecord[]> {
    const where = buildTrainerWhere(filter);
    return PublicPrismaModels.trainerProfile.findMany({
      where,
      include: {
        user: { select: { fullName: true } },
        modeSetting: true,
        skills: {
          include: {
            skill: { include: { category: true } },
            demoVideos: {
              where: { reviewStatus: ApprovalStatus.APPROVED },
            },
          },
        },
        offerings: {
          where: matchingOfferings(filter),
          include: {
            trainerSkill: { include: { skill: true } },
          },
          orderBy: { price: 'asc' },
        },
        reviews: {
          where: { isApproved: true },
          select: { rating: true },
        },
      },
      orderBy: [{ totalExperienceYears: 'desc' }, { publishedAt: 'desc' }],
    });
  },

  async findPublishedTrainerById(id: string): Promise<PublicTrainerDetailRecord | null> {
    return PublicPrismaModels.trainerProfile.findFirst({
      where: {
        AND: [{ id }, PUBLISHED_TRAINER_BASE_WHERE],
      },
      include: {
        user: { select: { fullName: true } },
        modeSetting: true,
        experiences: {
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
        },
        certifications: {
          orderBy: { issueDate: 'desc' },
        },
        skills: {
          include: {
            skill: { include: { category: true } },
            demoVideos: {
              where: { reviewStatus: ApprovalStatus.APPROVED },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
        offerings: {
          where: { isActive: true },
          include: {
            trainerSkill: { include: { skill: true } },
          },
          orderBy: { price: 'asc' },
        },
        reviews: {
          where: { isApproved: true, status: 'APPROVED' },
          select: { id: true, rating: true, title: true, comment: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
  },

  async findApprovedPublicDemos(
    filter: PublicDemosFilter,
  ): Promise<{ items: PublicDemoRecord[]; total: number }> {
    const where: Prisma.SkillDemoVideoWhereInput = {
      reviewStatus: ApprovalStatus.APPROVED,
      trainerSkill: {
        trainerProfile: PUBLISHED_TRAINER_BASE_WHERE,
        ...(filter.skillId ? { skillId: filter.skillId } : {}),
        ...(filter.categoryId ? { skill: { categoryId: filter.categoryId } } : {}),
      },
      ...(filter.q
        ? {
            OR: [
              { title: { contains: filter.q, mode: 'insensitive' } },
              { description: { contains: filter.q, mode: 'insensitive' } },
              {
                trainerSkill: {
                  skill: { name: { contains: filter.q, mode: 'insensitive' } },
                },
              },
              {
                trainerSkill: {
                  trainerProfile: {
                    user: { fullName: { contains: filter.q, mode: 'insensitive' } },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.skillDemoVideo.findMany({
        where,
        include: {
          trainerSkill: {
            include: {
              skill: { include: { category: true } },
              trainerProfile: {
                include: {
                  user: { select: { fullName: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      prisma.skillDemoVideo.count({ where }),
    ]);

    return { items, total };
  },

  async findPublicSkillsWithCounts() {
    return PublicPrismaModels.skillCategory.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        skills: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
          include: {
            _count: {
              select: {
                trainerSkills: {
                  where: {
                    trainerProfile: PUBLISHED_TRAINER_BASE_WHERE,
                  },
                },
              },
            },
          },
        },
      },
    });
  },

  async createContactInquiry(input: ContactInquiryInput) {
    return PublicPrismaModels.contactInquiry.create({
      data: {
        source: input.source ?? 'CONTACT_PAGE',
        name: input.name,
        email: input.email,
        phone: input.phone,
        subject: input.subject,
        message: input.message,
        trainerProfileId: input.trainerProfileId,
        trainerName: input.trainerName,
        skillName: input.skillName,
        offeringTitle: input.offeringTitle,
        preferredMode: input.preferredMode,
        preferredDate: input.preferredDate,
      trainingType: input.trainingType,
      learnersCount: input.learnersCount,
      },
    });
  },

  async findPublishedTrainerNameById(trainerProfileId: string): Promise<string | null> {
    const profile = await PublicPrismaModels.trainerProfile.findFirst({
      where: { id: trainerProfileId, isPublished: true },
      select: { user: { select: { fullName: true } } },
    });
    return profile?.user.fullName ?? null;
  },

  async notifyAdminsOfPublicInquiry(title: string, message: string) {
    const admins = await prisma.user.findMany({
      where: { roleCode: 'ADMIN', status: 'ACTIVE' },
      select: { id: true },
    });
    if (admins.length === 0) return;
    await prisma.notification.createMany({
      data: admins.map((a) => ({
        userId: a.id,
        type: 'GENERAL',
        title,
        message,
        link: '/admin/inquiries',
      })),
    });
  },
};
