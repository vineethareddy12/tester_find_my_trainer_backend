import { Prisma, TrainingMode, TrainingType } from '@prisma/client';
import { prisma } from '../../config/database';
import { OFFERINGS_CONSTANTS } from './offerings.constants';
import { OfferingsPrismaModels } from './offerings.model';
import {
  AdminOfferingsFilter,
  CreateOfferingInput,
  PlatformTrainingConfig,
  UpdateOfferingInput,
  UpsertModeSettingsInput,
} from './offerings.types';

const offeringInclude = {
  trainerSkill: {
    include: {
      skill: { include: { category: true } },
    },
  },
  _count: {
    select: {
      availabilityRules: true,
      batchGroups: true,
    },
  },
} as const;

export const offeringsRepository = {
  findModeSettingsByTrainer(trainerProfileId: string) {
    return OfferingsPrismaModels.trainerModeSetting.findUnique({
      where: { trainerProfileId },
    });
  },

  upsertModeSettings(trainerProfileId: string, data: UpsertModeSettingsInput) {
    return OfferingsPrismaModels.trainerModeSetting.upsert({
      where: { trainerProfileId },
      create: { trainerProfileId, ...data },
      update: data,
    });
  },

  findOwnedTrainerSkill(trainerSkillId: string, trainerProfileId: string) {
    return OfferingsPrismaModels.trainerSkill.findFirst({
      where: { id: trainerSkillId, trainerProfileId },
      include: {
        skill: { include: { category: true } },
        demoVideos: { select: { id: true, reviewStatus: true } },
      },
    });
  },

  listByTrainer(trainerProfileId: string) {
    return OfferingsPrismaModels.trainingOffering.findMany({
      where: { trainerProfileId },
      include: offeringInclude,
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });
  },

  findOwnedOffering(id: string, trainerProfileId: string) {
    return OfferingsPrismaModels.trainingOffering.findFirst({
      where: { id, trainerProfileId },
      include: offeringInclude,
    });
  },

  findOfferingById(id: string) {
    return OfferingsPrismaModels.trainingOffering.findUnique({
      where: { id },
      include: {
        ...offeringInclude,
        trainerProfile: {
          include: { user: { select: { fullName: true, email: true } } },
        },
      },
    });
  },

  async createOffering(
    trainerProfileId: string,
    payload: CreateOfferingInput,
    skillName: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const offering = await tx.trainingOffering.create({
        data: {
          trainerProfileId,
          trainerSkillId: payload.trainerSkillId,
          trainingMode: payload.trainingMode,
          trainingType: payload.trainingType,
          title: payload.title,
          description: payload.description ?? null,
          courseDurationValue: payload.courseDurationValue,
          courseDurationUnit: payload.courseDurationUnit,
          totalSessions: payload.totalSessions,
          price: payload.price,
          currency: payload.currency.toUpperCase(),
          minBatchSize: payload.minBatchSize,
          maxBatchSize: payload.maxBatchSize,
          isActive: payload.isActive ?? true,
        },
        include: offeringInclude,
      });

      if (payload.trainingType !== TrainingType.ONE_TO_ONE) {
        await tx.batchGroup.create({
          data: {
            trainingOfferingId: offering.id,
            name: `${skillName} — ${payload.title}`,
            trainingMode: payload.trainingMode,
            trainingType: payload.trainingType,
            minBatchSize: payload.minBatchSize,
            maxBatchSize: payload.maxBatchSize,
            enrolledCount: 0,
            status: 'OPEN',
          },
        });
      }

      return tx.trainingOffering.findUniqueOrThrow({
        where: { id: offering.id },
        include: offeringInclude,
      });
    });
  },

  updateOffering(id: string, data: UpdateOfferingInput) {
    return OfferingsPrismaModels.trainingOffering.update({
      where: { id },
      data: {
        ...data,
        ...(data.currency ? { currency: data.currency.toUpperCase() } : {}),
      },
      include: offeringInclude,
    });
  },

  deleteOffering(id: string) {
    return OfferingsPrismaModels.trainingOffering.delete({ where: { id } });
  },

  async findManyAdmin(filter: AdminOfferingsFilter) {
    const where: Prisma.TrainingOfferingWhereInput = {
      ...(filter.trainingMode ? { trainingMode: filter.trainingMode } : {}),
      ...(filter.trainingType ? { trainingType: filter.trainingType } : {}),
      ...(filter.isActive !== undefined ? { isActive: filter.isActive } : {}),
      ...(filter.trainerProfileId ? { trainerProfileId: filter.trainerProfileId } : {}),
      ...(filter.search
        ? {
            OR: [
              { title: { contains: filter.search, mode: 'insensitive' } },
              { trainerSkill: { skill: { name: { contains: filter.search, mode: 'insensitive' } } } },
              { trainerProfile: { user: { fullName: { contains: filter.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      OfferingsPrismaModels.trainingOffering.findMany({
        where,
        include: {
          ...offeringInclude,
          trainerProfile: {
            include: { user: { select: { fullName: true, email: true } } },
          },
        },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        orderBy: { createdAt: 'desc' },
      }),
      OfferingsPrismaModels.trainingOffering.count({ where }),
    ]);

    return { items, total };
  },

  async updateCompliance(
    id: string,
    isActive: boolean,
    complianceNotes: string | null | undefined,
    adminUserId: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainingOffering.update({
        where: { id },
        data: {
          isActive,
          complianceNotes: complianceNotes ?? null,
        },
        include: {
          ...offeringInclude,
          trainerProfile: {
            include: { user: { select: { fullName: true, email: true } } },
          },
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: isActive ? 'TRAINING_OFFERING_ACTIVATED' : 'TRAINING_OFFERING_DEACTIVATED',
          targetEntity: 'TrainingOffering',
          targetId: id,
          metadata: { isActive, complianceNotes: complianceNotes ?? null },
        },
      });

      return updated;
    });
  },

  async updateAdminDisplayPrice(
    id: string,
    adminDisplayPrice: number | null,
    currency: string | undefined,
    adminUserId: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.trainingOffering.update({
        where: { id },
        data: {
          adminDisplayPrice,
          ...(currency ? { currency } : {}),
        },
        include: {
          ...offeringInclude,
          trainerProfile: {
            include: { user: { select: { fullName: true, email: true } } },
          },
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'TRAINING_OFFERING_ADMIN_PRICING_UPDATED',
          targetEntity: 'TrainingOffering',
          targetId: id,
          metadata: { adminDisplayPrice, currency: updated.currency },
        },
      });

      return updated;
    });
  },

  getTrainingConfigSetting() {
    return OfferingsPrismaModels.platformSetting.findUnique({
      where: { key: OFFERINGS_CONSTANTS.SETTING_KEY_TRAINING_CONFIG },
    });
  },

  async saveTrainingConfigSetting(config: PlatformTrainingConfig, adminUserId: string) {
    return prisma.$transaction(async (tx) => {
      const saved = await tx.platformSetting.upsert({
        where: { key: OFFERINGS_CONSTANTS.SETTING_KEY_TRAINING_CONFIG },
        create: {
          key: OFFERINGS_CONSTANTS.SETTING_KEY_TRAINING_CONFIG,
          value: config as unknown as Prisma.InputJsonValue,
          description: 'Platform training modes, batch capacity presets, and pricing guidelines',
        },
        update: {
          value: config as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'TRAINING_CONFIG_UPDATED',
          targetEntity: 'PlatformSetting',
          targetId: saved.id,
          metadata: config as unknown as Prisma.InputJsonValue,
        },
      });

      return saved;
    });
  },

  async getCategoryOfferingsSummary() {
    const categories = await OfferingsPrismaModels.skillCategory.findMany({
      include: {
        skills: {
          include: {
            trainerSkills: {
              include: {
                offerings: {
                  select: { id: true, isActive: true, trainingMode: true },
                },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return categories.map((cat) => {
      const offerings = cat.skills.flatMap((s) => s.trainerSkills.flatMap((ts) => ts.offerings));
      return {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        isActive: cat.isActive,
        skillsCount: cat.skills.length,
        totalOfferings: offerings.length,
        activeOfferings: offerings.filter((o) => o.isActive).length,
        onlineOfferings: offerings.filter((o) => o.trainingMode === TrainingMode.ONLINE).length,
        offlineOfferings: offerings.filter((o) => o.trainingMode === TrainingMode.OFFLINE).length,
      };
    });
  },
};
