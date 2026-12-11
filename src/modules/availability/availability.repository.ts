import { DayOfWeek, Prisma, SlotStatus, TrainingMode } from '@prisma/client';
import { prisma } from '../../config/database';
import { parseUtcDateOnly } from '../../common/utils/timezone.utils';
import { offeringSelectFields } from './availability.mapper';
import { AvailabilityPrismaModels } from './availability.model';
import {
  AdminAvailabilityFilter,
  AdminBlockedDatesFilter,
  CreateBlockedDateInput,
  SlotsFilter,
} from './availability.types';

const ruleInclude = {
  trainerSkill: { include: { skill: { include: { category: true } } } },
  trainingOffering: { select: offeringSelectFields },
  _count: { select: { availabilitySlots: true } },
} as const;

const slotInclude = {
  trainerSkill: { include: { skill: true } },
  trainingOffering: { select: offeringSelectFields },
} as const;

export interface SlotCreateData {
  trainerProfileId: string;
  availabilityRuleId: string;
  trainerSkillId: string;
  trainingOfferingId: string | null;
  trainingMode: TrainingMode;
  slotDate: Date;
  startTime: string;
  endTime: string;
  startUtc: Date;
  endUtc: Date;
  timeZone: string;
  totalCapacity: number;
  bookedSeats: number;
  status: SlotStatus;
}

export const availabilityRepository = {
  findOwnedTrainerSkill(trainerSkillId: string, trainerProfileId: string) {
    return AvailabilityPrismaModels.trainerSkill.findFirst({
      where: { id: trainerSkillId, trainerProfileId },
      include: {
        skill: true,
        demoVideos: { select: { id: true, reviewStatus: true } },
      },
    });
  },

  findOwnedOffering(offeringId: string, trainerProfileId: string) {
    return AvailabilityPrismaModels.trainingOffering.findFirst({
      where: { id: offeringId, trainerProfileId },
    });
  },

  listRulesByTrainer(trainerProfileId: string) {
    return AvailabilityPrismaModels.trainerAvailability.findMany({
      where: { trainerProfileId },
      include: ruleInclude,
      orderBy: [{ isActive: 'desc' }, { startTime: 'asc' }],
    });
  },

  listActiveRulesByTrainer(trainerProfileId: string, excludeRuleId?: string) {
    return AvailabilityPrismaModels.trainerAvailability.findMany({
      where: {
        trainerProfileId,
        isActive: true,
        ...(excludeRuleId ? { id: { not: excludeRuleId } } : {}),
      },
      include: ruleInclude,
    });
  },

  findOwnedRule(id: string, trainerProfileId: string) {
    return AvailabilityPrismaModels.trainerAvailability.findFirst({
      where: { id, trainerProfileId },
      include: ruleInclude,
    });
  },

  findRuleById(id: string) {
    return AvailabilityPrismaModels.trainerAvailability.findUnique({
      where: { id },
      include: {
        ...ruleInclude,
        trainerProfile: { include: { user: { select: { fullName: true, email: true } } } },
      },
    });
  },

  listBlockedDatesByTrainer(trainerProfileId: string) {
    return AvailabilityPrismaModels.trainerBlockedDate.findMany({
      where: { trainerProfileId },
      orderBy: { startDate: 'asc' },
    });
  },

  findOwnedBlockedDate(id: string, trainerProfileId: string) {
    return AvailabilityPrismaModels.trainerBlockedDate.findFirst({
      where: { id, trainerProfileId },
    });
  },

  createBlockedDate(trainerProfileId: string, payload: CreateBlockedDateInput) {
    return AvailabilityPrismaModels.trainerBlockedDate.create({
      data: {
        trainerProfileId,
        startDate: parseUtcDateOnly(payload.startDate),
        endDate: parseUtcDateOnly(payload.endDate),
        allDay: payload.allDay,
        startTime: payload.allDay ? null : payload.startTime ?? null,
        endTime: payload.allDay ? null : payload.endTime ?? null,
        reason: payload.reason ?? null,
      },
    });
  },

  deleteBlockedDate(id: string) {
    return AvailabilityPrismaModels.trainerBlockedDate.delete({ where: { id } });
  },

  countBookedFutureSlotsForRule(ruleId: string) {
    return AvailabilityPrismaModels.availabilitySlot.count({
      where: {
        availabilityRuleId: ruleId,
        bookedSeats: { gt: 0 },
        slotDate: { gte: parseUtcDateOnly(new Date().toISOString().slice(0, 10)) },
      },
    });
  },

  async createRuleWithSlots(
    data: {
      trainerProfileId: string;
      trainerSkillId: string;
      trainingOfferingId: string | null;
      trainingMode: TrainingMode;
      daysOfWeek: DayOfWeek[];
      startTime: string;
      endTime: string;
      timeZone: string;
      sessionDurationMinutes: number;
      capacity: number;
      effectiveStartDate: Date;
      effectiveEndDate: Date;
      notes: string | null;
    },
    buildSlotsFn: (ruleId: string) => SlotCreateData[],
  ) {
    return prisma.$transaction(async (tx) => {
      const rule = await tx.trainerAvailability.create({
        data: { ...data, isActive: true },
      });

      const slots = buildSlotsFn(rule.id);
      if (slots.length > 0) {
        await tx.availabilitySlot.createMany({ data: slots });
      }

      return tx.trainerAvailability.findUniqueOrThrow({
        where: { id: rule.id },
        include: ruleInclude,
      });
    });
  },

  async createRulesBatchWithSlots(
    entries: Array<{
      data: {
        trainerProfileId: string;
        trainerSkillId: string;
        trainingOfferingId: string | null;
        trainingMode: TrainingMode;
        daysOfWeek: DayOfWeek[];
        startTime: string;
        endTime: string;
        timeZone: string;
        sessionDurationMinutes: number;
        capacity: number;
        effectiveStartDate: Date;
        effectiveEndDate: Date;
        notes: string | null;
      };
      buildSlotsFn: (ruleId: string) => SlotCreateData[];
    }>,
  ) {
    return prisma.$transaction(async (tx) => {
      const createdRules = [];
      for (const entry of entries) {
        const rule = await tx.trainerAvailability.create({
          data: { ...entry.data, isActive: true },
        });
        const slots = entry.buildSlotsFn(rule.id);
        if (slots.length > 0) {
          await tx.availabilitySlot.createMany({ data: slots });
        }
        const full = await tx.trainerAvailability.findUniqueOrThrow({
          where: { id: rule.id },
          include: ruleInclude,
        });
        createdRules.push(full);
      }
      return createdRules;
    });
  },

  async updateRuleWithSlots(
    ruleId: string,
    data: Prisma.TrainerAvailabilityUpdateInput,
    buildSlotsFn: () => SlotCreateData[],
    isActive: boolean,
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.trainerAvailability.update({
        where: { id: ruleId },
        data,
      });

      await tx.availabilitySlot.deleteMany({
        where: {
          availabilityRuleId: ruleId,
          bookedSeats: 0,
        },
      });

      if (isActive) {
        const slots = buildSlotsFn();
        if (slots.length > 0) {
          await tx.availabilitySlot.createMany({ data: slots });
        }
      }

      return tx.trainerAvailability.findUniqueOrThrow({
        where: { id: ruleId },
        include: ruleInclude,
      });
    });
  },

  async replaceUnbookedSlotsForRule(ruleId: string, slots: SlotCreateData[], isActive: boolean) {
    await prisma.$transaction(async (tx) => {
      await tx.availabilitySlot.deleteMany({
        where: { availabilityRuleId: ruleId, bookedSeats: 0 },
      });
      if (isActive && slots.length > 0) {
        await tx.availabilitySlot.createMany({ data: slots });
      }
    });
  },

  deleteRule(ruleId: string) {
    return AvailabilityPrismaModels.trainerAvailability.delete({ where: { id: ruleId } });
  },

  async findSlots(filter: SlotsFilter) {
    if (
      (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) ||
      (filter.fromTime && filter.toTime && filter.fromTime >= filter.toTime)
    ) {
      return { items: [], total: 0 };
    }

    const where: Prisma.AvailabilitySlotWhereInput = {
      ...(filter.trainerProfileId ? { trainerProfileId: filter.trainerProfileId } : {}),
      ...(filter.trainerSkillId ? { trainerSkillId: filter.trainerSkillId } : {}),
      ...(filter.skillId ? { trainerSkill: { skillId: filter.skillId } } : {}),
      ...(filter.trainingMode ? { trainingMode: filter.trainingMode } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.fromDate || filter.toDate
        ? {
            slotDate: {
              ...(filter.fromDate ? { gte: parseUtcDateOnly(filter.fromDate) } : {}),
              ...(filter.toDate ? { lte: parseUtcDateOnly(filter.toDate) } : {}),
            },
          }
        : {}),
      ...(filter.fromTime ? { endTime: { gt: filter.fromTime } } : {}),
      ...(filter.toTime ? { startTime: { lt: filter.toTime } } : {}),
      ...(filter.search
        ? {
            OR: [
              { trainerSkill: { skill: { name: { contains: filter.search, mode: 'insensitive' } } } },
              { trainingOffering: { title: { contains: filter.search, mode: 'insensitive' } } },
              { trainerProfile: { user: { fullName: { contains: filter.search, mode: 'insensitive' } } } },
              { trainerProfile: { user: { email: { contains: filter.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      AvailabilityPrismaModels.availabilitySlot.findMany({
        where,
        include: {
          ...slotInclude,
          trainerProfile: { include: { user: { select: { fullName: true, email: true } } } },
        },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
      }),
      AvailabilityPrismaModels.availabilitySlot.count({ where }),
    ]);

    return { items, total };
  },

  async findManyRulesAdmin(filter: AdminAvailabilityFilter) {
    if (
      (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) ||
      (filter.fromTime && filter.toTime && filter.fromTime >= filter.toTime)
    ) {
      return { items: [], total: 0 };
    }

    const where: Prisma.TrainerAvailabilityWhereInput = {
      ...(filter.trainerProfileId ? { trainerProfileId: filter.trainerProfileId } : {}),
      ...(filter.skillId ? { trainerSkill: { skillId: filter.skillId } } : {}),
      ...(filter.trainingMode ? { trainingMode: filter.trainingMode } : {}),
      ...(filter.isActive !== undefined ? { isActive: filter.isActive } : {}),
      ...(filter.fromDate ? { effectiveEndDate: { gte: parseUtcDateOnly(filter.fromDate) } } : {}),
      ...(filter.toDate ? { effectiveStartDate: { lte: parseUtcDateOnly(filter.toDate) } } : {}),
      ...(filter.fromTime ? { endTime: { gt: filter.fromTime } } : {}),
      ...(filter.toTime ? { startTime: { lt: filter.toTime } } : {}),
      ...(filter.search
        ? {
            OR: [
              { trainerSkill: { skill: { name: { contains: filter.search, mode: 'insensitive' } } } },
              { trainingOffering: { title: { contains: filter.search, mode: 'insensitive' } } },
              { trainerProfile: { user: { fullName: { contains: filter.search, mode: 'insensitive' } } } },
              { trainerProfile: { user: { email: { contains: filter.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      AvailabilityPrismaModels.trainerAvailability.findMany({
        where,
        include: {
          ...ruleInclude,
          trainerProfile: { include: { user: { select: { fullName: true, email: true } } } },
        },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      }),
      AvailabilityPrismaModels.trainerAvailability.count({ where }),
    ]);

    return { items, total };
  },

  listAllActiveRulesAdmin() {
    return AvailabilityPrismaModels.trainerAvailability.findMany({
      where: { isActive: true },
      include: {
        ...ruleInclude,
        trainerProfile: { include: { user: { select: { fullName: true, email: true } } } },
      },
    });
  },

  listAllBlockedDatesAdmin(filter: AdminBlockedDatesFilter = {}) {
    if (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) {
      return Promise.resolve([]);
    }
    return AvailabilityPrismaModels.trainerBlockedDate.findMany({
      where: {
        ...(filter.trainerProfileId ? { trainerProfileId: filter.trainerProfileId } : {}),
        ...(filter.fromDate ? { endDate: { gte: parseUtcDateOnly(filter.fromDate) } } : {}),
        ...(filter.toDate ? { startDate: { lte: parseUtcDateOnly(filter.toDate) } } : {}),
        ...(filter.search
          ? {
              OR: [
                { reason: { contains: filter.search, mode: 'insensitive' } },
                { trainerProfile: { user: { fullName: { contains: filter.search, mode: 'insensitive' } } } },
                { trainerProfile: { user: { email: { contains: filter.search, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      },
      include: {
        trainerProfile: { include: { user: { select: { fullName: true, email: true } } } },
      },
      orderBy: { startDate: 'asc' },
    });
  },

  async createAdminAuditLog(
    adminUserId: string,
    action: string,
    targetEntity: string,
    targetId: string,
    metadata?: Prisma.InputJsonValue,
  ) {
    await AvailabilityPrismaModels.adminAuditLog.create({
      data: {
        adminUserId,
        action,
        targetEntity,
        targetId,
        metadata,
      },
    });
  },
};
