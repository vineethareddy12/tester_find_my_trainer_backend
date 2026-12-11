import { ApprovalStatus, DayOfWeek, SlotStatus, TrainerBlockedDate, TrainingMode } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError } from '../../common/errors';
import {
  formatUtcDateOnly,
  getDayOfWeekFromUtcDateStr,
  localDateTimeToUtc,
  minutesToHHmm,
  parseTimeToMinutes,
  parseUtcDateOnly,
} from '../../common/utils/timezone.utils';
import {
  getTrainerProfileOrThrow,
  recalculateProfileCompletion,
  requireApprovedTrainerAccount,
} from '../trainer/trainer.shared';
import { AVAILABILITY_CONSTANTS } from './availability.constants';
import { AdminScheduleConflictDto } from './availability.dto';
import {
  AdminRuleWithRelations,
  toAdminAvailabilityRuleDto,
  toAdminAvailabilitySlotDto,
  toAdminBlockedDateDto,
  toAvailabilityRuleDto,
  toAvailabilitySlotDto,
  toBlockedDateDto,
} from './availability.mapper';
import { availabilityRepository, SlotCreateData } from './availability.repository';
import {
  AdminAvailabilityFilter,
  AdminBlockedDatesFilter,
  AdminConflictsFilter,
  AvailabilityRuleCandidate,
  ConflictDetail,
  CreateAvailabilityBatchInput,
  CreateAvailabilityRuleInput,
  CreateBlockedDateInput,
  SlotsFilter,
  UpdateAvailabilityRuleInput,
} from './availability.types';

function addDaysToDateStr(dateStr: string, days: number): string {
  const dt = parseUtcDateOnly(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcDateOnly(dt);
}

/**
 * Pure conflict prevention helper comparing two rules with timezone-normalized UTC instants.
 * Evaluates a 14-day projection inside the overlapping effective date window so timezone
 * day-shifts (e.g. America/New_York night overlapping Asia/Kolkata morning) are caught accurately.
 */
export function rulesConflict(
  candidate: AvailabilityRuleCandidate,
  existing: AvailabilityRuleCandidate & { id: string },
): string | null {
  if (
    candidate.effectiveStartDate > existing.effectiveEndDate ||
    existing.effectiveStartDate > candidate.effectiveEndDate
  ) {
    return null;
  }

  const overlapStart =
    candidate.effectiveStartDate > existing.effectiveStartDate
      ? candidate.effectiveStartDate
      : existing.effectiveStartDate;
  const overlapEnd =
    candidate.effectiveEndDate < existing.effectiveEndDate
      ? candidate.effectiveEndDate
      : existing.effectiveEndDate;

  const candidateDays = new Set<DayOfWeek>(candidate.daysOfWeek);
  const existingDays = new Set<DayOfWeek>(existing.daysOfWeek);

  for (let offset = 0; offset < 14; offset += 1) {
    const dateA = addDaysToDateStr(overlapStart, offset);
    if (dateA > overlapEnd) break;
    if (!candidateDays.has(getDayOfWeekFromUtcDateStr(dateA))) continue;

    const startUtcA = localDateTimeToUtc(dateA, candidate.startTime, candidate.timeZone).getTime();
    const endUtcA = localDateTimeToUtc(dateA, candidate.endTime, candidate.timeZone).getTime();

    for (const dayDelta of [-1, 0, 1]) {
      const dateB = addDaysToDateStr(dateA, dayDelta);
      if (dateB < existing.effectiveStartDate || dateB > existing.effectiveEndDate) continue;
      if (!existingDays.has(getDayOfWeekFromUtcDateStr(dateB))) continue;

      const startUtcB = localDateTimeToUtc(dateB, existing.startTime, existing.timeZone).getTime();
      const endUtcB = localDateTimeToUtc(dateB, existing.endTime, existing.timeZone).getTime();

      if (startUtcA < endUtcB && startUtcB < endUtcA) {
        return dateA;
      }
    }
  }

  return null;
}

export function findConflictingRule(
  candidate: AvailabilityRuleCandidate,
  existingRules: Array<AvailabilityRuleCandidate & { id: string }>,
): ConflictDetail | null {
  for (const existing of existingRules) {
    if (candidate.id && existing.id === candidate.id) continue;
    const conflictDate = rulesConflict(candidate, existing);
    if (conflictDate) {
      return {
        conflictingRuleId: existing.id,
        conflictingSkillName: existing.skillName || 'Another skill',
        conflictingTrainingMode: existing.trainingMode,
        conflictingDays: existing.daysOfWeek,
        conflictingStartTime: existing.startTime,
        conflictingEndTime: existing.endTime,
        conflictingTimeZone: existing.timeZone,
        sampleConflictDate: conflictDate,
      };
    }
  }
  return null;
}

export function buildSlotsForRule(
  rule: {
    id: string;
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
    effectiveStartDate: string;
    effectiveEndDate: string;
  },
  blockedDates: Array<Pick<TrainerBlockedDate, 'startDate' | 'endDate' | 'allDay' | 'startTime' | 'endTime'>>,
): SlotCreateData[] {
  const slots: SlotCreateData[] = [];
  const startMinutes = parseTimeToMinutes(rule.startTime);
  const endMinutes = parseTimeToMinutes(rule.endTime);
  const daySet = new Set(rule.daysOfWeek);

  const normalizedBlocks = blockedDates.map((b) => ({
    startDate: formatUtcDateOnly(b.startDate),
    endDate: formatUtcDateOnly(b.endDate),
    allDay: b.allDay,
    startMin: b.startTime ? parseTimeToMinutes(b.startTime) : 0,
    endMin: b.endTime ? parseTimeToMinutes(b.endTime) : 24 * 60,
  }));

  const todayStr = new Date().toISOString().slice(0, 10);
  const effectiveStart =
    rule.effectiveStartDate < todayStr && rule.effectiveEndDate >= todayStr
      ? todayStr
      : rule.effectiveStartDate;

  for (let dayOffset = 0; dayOffset < AVAILABILITY_CONSTANTS.MAX_SLOT_GENERATION_DAYS; dayOffset += 1) {
    const dateStr = addDaysToDateStr(effectiveStart, dayOffset);
    if (dateStr > rule.effectiveEndDate) break;
    if (!daySet.has(getDayOfWeekFromUtcDateStr(dateStr))) continue;

    const blocksForDay = normalizedBlocks.filter(
      (b) => dateStr >= b.startDate && dateStr <= b.endDate,
    );
    if (blocksForDay.some((b) => b.allDay)) {
      continue;
    }

    const slotDate = parseUtcDateOnly(dateStr);
    for (
      let cursor = startMinutes;
      cursor + rule.sessionDurationMinutes <= endMinutes;
      cursor += rule.sessionDurationMinutes
    ) {
      const slotEndMin = cursor + rule.sessionDurationMinutes;
      const isPartiallyBlocked = blocksForDay.some(
        (b) => !b.allDay && cursor < b.endMin && b.startMin < slotEndMin,
      );
      if (isPartiallyBlocked) continue;

      const sTime = minutesToHHmm(cursor);
      const eTime = minutesToHHmm(slotEndMin);
      slots.push({
        trainerProfileId: rule.trainerProfileId,
        availabilityRuleId: rule.id,
        trainerSkillId: rule.trainerSkillId,
        trainingOfferingId: rule.trainingOfferingId,
        trainingMode: rule.trainingMode,
        slotDate,
        startTime: sTime,
        endTime: eTime,
        startUtc: localDateTimeToUtc(dateStr, sTime, rule.timeZone),
        endUtc: localDateTimeToUtc(dateStr, eTime, rule.timeZone),
        timeZone: rule.timeZone,
        totalCapacity: rule.capacity,
        bookedSeats: 0,
        status: SlotStatus.AVAILABLE,
      });
    }
  }

  return slots;
}

function isSlotBlockedByDates(
  slotDateStr: string,
  slotStartMin: number,
  slotEndMin: number,
  blockedDates: TrainerBlockedDate[],
): boolean {
  return blockedDates.some((b) => {
    const startStr = formatUtcDateOnly(b.startDate);
    const endStr = formatUtcDateOnly(b.endDate);
    if (slotDateStr < startStr || slotDateStr > endStr) return false;
    if (b.allDay) return true;
    if (!b.startTime || !b.endTime) return true;
    const bStart = parseTimeToMinutes(b.startTime);
    const bEnd = parseTimeToMinutes(b.endTime);
    return slotStartMin < bEnd && bStart < slotEndMin;
  });
}

async function syncTrainerSlotsWithBlocks(trainerProfileId: string): Promise<void> {
  const [rules, blockedDates] = await Promise.all([
    availabilityRepository.listRulesByTrainer(trainerProfileId),
    availabilityRepository.listBlockedDatesByTrainer(trainerProfileId),
  ]);

  for (const rule of rules) {
    const slots = rule.isActive
      ? buildSlotsForRule(
          {
            id: rule.id,
            trainerProfileId: rule.trainerProfileId,
            trainerSkillId: rule.trainerSkillId,
            trainingOfferingId: rule.trainingOfferingId,
            trainingMode: rule.trainingMode,
            daysOfWeek: rule.daysOfWeek,
            startTime: rule.startTime,
            endTime: rule.endTime,
            timeZone: rule.timeZone,
            sessionDurationMinutes: rule.sessionDurationMinutes,
            capacity: rule.capacity,
            effectiveStartDate: formatUtcDateOnly(rule.effectiveStartDate),
            effectiveEndDate: formatUtcDateOnly(rule.effectiveEndDate),
          },
          blockedDates,
        )
      : [];

    await availabilityRepository.replaceUnbookedSlotsForRule(rule.id, slots, rule.isActive);
  }
}

export const availabilityService = {
  async listMyRules(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    const rows = await availabilityRepository.listRulesByTrainer(profile.id);
    return rows.map(toAvailabilityRuleDto);
  },

  async createRule(userId: string, payload: CreateAvailabilityRuleInput) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const ownedSkill = await availabilityRepository.findOwnedTrainerSkill(
      payload.trainerSkillId,
      profile.id,
    );
    if (!ownedSkill) {
      throw new BadRequestError('Selected skill does not belong to your trainer profile');
    }
    const hasDemo = ownedSkill.demoVideos.some((d) => d.reviewStatus !== ApprovalStatus.REJECTED);
    if (!hasDemo) {
      throw new BadRequestError(
        `Please upload a demo video for "${ownedSkill.skill.name}" under Demo Videos before creating availability slots.`,
      );
    }

    let derivedCapacity = payload.capacity ?? 1;
    let offeringId: string | null = null;
    if (payload.trainingOfferingId) {
      const offering = await availabilityRepository.findOwnedOffering(
        payload.trainingOfferingId,
        profile.id,
      );
      if (!offering) {
        throw new BadRequestError('Selected training offering does not belong to you');
      }
      if (offering.trainerSkillId !== payload.trainerSkillId || offering.trainingMode !== payload.trainingMode) {
        throw new BadRequestError('Offering must match the selected skill and training mode');
      }
      offeringId = offering.id;
      if (payload.capacity === undefined) {
        derivedCapacity = offering.maxBatchSize;
      }
    }

    const existingRules = await availabilityRepository.listActiveRulesByTrainer(profile.id);
    const conflict = findConflictingRule(
      {
        trainerSkillId: payload.trainerSkillId,
        trainingMode: payload.trainingMode,
        daysOfWeek: payload.daysOfWeek,
        startTime: payload.startTime,
        endTime: payload.endTime,
        timeZone: payload.timeZone,
        effectiveStartDate: payload.effectiveStartDate,
        effectiveEndDate: payload.effectiveEndDate,
      },
      existingRules.map((r) => ({
        id: r.id,
        trainerSkillId: r.trainerSkillId,
        skillName: r.trainerSkill.skill.name,
        trainingMode: r.trainingMode,
        daysOfWeek: r.daysOfWeek,
        startTime: r.startTime,
        endTime: r.endTime,
        timeZone: r.timeZone,
        effectiveStartDate: formatUtcDateOnly(r.effectiveStartDate),
        effectiveEndDate: formatUtcDateOnly(r.effectiveEndDate),
      })),
    );

    if (conflict) {
      throw new ConflictError(
        `Schedule conflict with ${conflict.conflictingSkillName} (${conflict.conflictingTrainingMode}) ${conflict.conflictingStartTime}–${conflict.conflictingEndTime} ${conflict.conflictingTimeZone} on ${conflict.sampleConflictDate}`,
        conflict,
      );
    }

    const blockedDates = await availabilityRepository.listBlockedDatesByTrainer(profile.id);

    const created = await availabilityRepository.createRuleWithSlots(
      {
        trainerProfileId: profile.id,
        trainerSkillId: payload.trainerSkillId,
        trainingOfferingId: offeringId,
        trainingMode: payload.trainingMode,
        daysOfWeek: Array.from(new Set(payload.daysOfWeek)),
        startTime: payload.startTime,
        endTime: payload.endTime,
        timeZone: payload.timeZone,
        sessionDurationMinutes: payload.sessionDurationMinutes,
        capacity: derivedCapacity,
        effectiveStartDate: parseUtcDateOnly(payload.effectiveStartDate),
        effectiveEndDate: parseUtcDateOnly(payload.effectiveEndDate),
        notes: payload.notes ?? null,
      },
      (ruleId) =>
        buildSlotsForRule(
          {
            id: ruleId,
            trainerProfileId: profile.id,
            trainerSkillId: payload.trainerSkillId,
            trainingOfferingId: offeringId,
            trainingMode: payload.trainingMode,
            daysOfWeek: Array.from(new Set(payload.daysOfWeek)),
            startTime: payload.startTime,
            endTime: payload.endTime,
            timeZone: payload.timeZone,
            sessionDurationMinutes: payload.sessionDurationMinutes,
            capacity: derivedCapacity,
            effectiveStartDate: payload.effectiveStartDate,
            effectiveEndDate: payload.effectiveEndDate,
          },
          blockedDates,
        ),
    );

    await recalculateProfileCompletion(profile.id);
    return toAvailabilityRuleDto(created);
  },

  async createRulesBatch(userId: string, payload: CreateAvailabilityBatchInput) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const ownedSkill = await availabilityRepository.findOwnedTrainerSkill(
      payload.trainerSkillId,
      profile.id,
    );
    if (!ownedSkill) {
      throw new BadRequestError('Selected skill does not belong to your trainer profile');
    }
    const hasDemo = ownedSkill.demoVideos.some((d) => d.reviewStatus !== ApprovalStatus.REJECTED);
    if (!hasDemo) {
      throw new BadRequestError(
        `Please upload a demo video for "${ownedSkill.skill.name}" under Demo Videos before creating availability slots.`,
      );
    }

    let derivedCapacity = payload.capacity ?? 1;
    let offeringId: string | null = null;
    if (payload.trainingOfferingId) {
      const offering = await availabilityRepository.findOwnedOffering(
        payload.trainingOfferingId,
        profile.id,
      );
      if (!offering) {
        throw new BadRequestError('Selected training offering does not belong to you');
      }
      if (offering.trainerSkillId !== payload.trainerSkillId || offering.trainingMode !== payload.trainingMode) {
        throw new BadRequestError('Offering must match the selected skill and training mode');
      }
      offeringId = offering.id;
      if (payload.capacity === undefined) {
        derivedCapacity = offering.maxBatchSize;
      }
    }

    const existingRules = await availabilityRepository.listActiveRulesByTrainer(profile.id);
    const pool: Array<AvailabilityRuleCandidate & { id: string }> = existingRules.map((r) => ({
      id: r.id,
      trainerSkillId: r.trainerSkillId,
      skillName: r.trainerSkill.skill.name,
      trainingMode: r.trainingMode,
      daysOfWeek: r.daysOfWeek,
      startTime: r.startTime,
      endTime: r.endTime,
      timeZone: r.timeZone,
      effectiveStartDate: formatUtcDateOnly(r.effectiveStartDate),
      effectiveEndDate: formatUtcDateOnly(r.effectiveEndDate),
    }));

    for (let idx = 0; idx < payload.schedules.length; idx += 1) {
      const w = payload.schedules[idx];
      const normalizedDays = Array.from(new Set(w.daysOfWeek));
      const candidate: AvailabilityRuleCandidate = {
        trainerSkillId: payload.trainerSkillId,
        skillName: `${ownedSkill.skill.name} (Window #${idx + 1})`,
        trainingMode: payload.trainingMode,
        daysOfWeek: normalizedDays,
        startTime: w.startTime,
        endTime: w.endTime,
        timeZone: payload.timeZone,
        effectiveStartDate: payload.effectiveStartDate,
        effectiveEndDate: payload.effectiveEndDate,
      };
      const conflict = findConflictingRule(candidate, pool);
      if (conflict) {
        throw new ConflictError(
          `Schedule window #${idx + 1} (${normalizedDays.join(', ')} ${w.startTime}–${w.endTime}) conflicts with ${conflict.conflictingSkillName} (${conflict.conflictingTrainingMode}) ${conflict.conflictingStartTime}–${conflict.conflictingEndTime} ${conflict.conflictingTimeZone} on ${conflict.sampleConflictDate}`,
          conflict,
        );
      }
      pool.push({ ...candidate, id: `pending-${idx}` });
    }

    const blockedDates = await availabilityRepository.listBlockedDatesByTrainer(profile.id);
    const createdRows = await availabilityRepository.createRulesBatchWithSlots(
      payload.schedules.map((w) => {
        const normalizedDays = Array.from(new Set(w.daysOfWeek));
        return {
          data: {
            trainerProfileId: profile.id,
            trainerSkillId: payload.trainerSkillId,
            trainingOfferingId: offeringId,
            trainingMode: payload.trainingMode,
            daysOfWeek: normalizedDays,
            startTime: w.startTime,
            endTime: w.endTime,
            timeZone: payload.timeZone,
            sessionDurationMinutes: payload.sessionDurationMinutes,
            capacity: derivedCapacity,
            effectiveStartDate: parseUtcDateOnly(payload.effectiveStartDate),
            effectiveEndDate: parseUtcDateOnly(payload.effectiveEndDate),
            notes: payload.notes ?? null,
          },
          buildSlotsFn: (ruleId: string) =>
            buildSlotsForRule(
              {
                id: ruleId,
                trainerProfileId: profile.id,
                trainerSkillId: payload.trainerSkillId,
                trainingOfferingId: offeringId,
                trainingMode: payload.trainingMode,
                daysOfWeek: normalizedDays,
                startTime: w.startTime,
                endTime: w.endTime,
                timeZone: payload.timeZone,
                sessionDurationMinutes: payload.sessionDurationMinutes,
                capacity: derivedCapacity,
                effectiveStartDate: payload.effectiveStartDate,
                effectiveEndDate: payload.effectiveEndDate,
              },
              blockedDates,
            ),
        };
      }),
    );

    await recalculateProfileCompletion(profile.id);
    return createdRows.map(toAvailabilityRuleDto);
  },

  async updateRule(userId: string, ruleId: string, payload: UpdateAvailabilityRuleInput) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const existing = await availabilityRepository.findOwnedRule(ruleId, profile.id);
    if (!existing) {
      throw new NotFoundError('Availability rule not found');
    }

    const nextMode = payload.trainingMode ?? existing.trainingMode;
    const nextDays = Array.from(new Set(payload.daysOfWeek ?? existing.daysOfWeek));
    const nextStart = payload.startTime ?? existing.startTime;
    const nextEnd = payload.endTime ?? existing.endTime;
    const nextTz = payload.timeZone ?? existing.timeZone;
    const nextDuration = payload.sessionDurationMinutes ?? existing.sessionDurationMinutes;
    const nextCapacity = payload.capacity ?? existing.capacity;
    const nextEffStart = payload.effectiveStartDate ?? formatUtcDateOnly(existing.effectiveStartDate);
    const nextEffEnd = payload.effectiveEndDate ?? formatUtcDateOnly(existing.effectiveEndDate);
    const nextActive = payload.isActive ?? existing.isActive;
    const nextOfferingId =
      payload.trainingOfferingId !== undefined
        ? payload.trainingOfferingId
        : existing.trainingOfferingId;

    if (parseTimeToMinutes(nextEnd) <= parseTimeToMinutes(nextStart)) {
      throw new BadRequestError('End time must be after start time');
    }
    if (parseTimeToMinutes(nextEnd) - parseTimeToMinutes(nextStart) < nextDuration) {
      throw new BadRequestError('Time window must be at least as long as one session duration');
    }
    if (nextEffEnd < nextEffStart) {
      throw new BadRequestError('Effective end date must be on or after start date');
    }

    if (nextOfferingId) {
      const offering = await availabilityRepository.findOwnedOffering(nextOfferingId, profile.id);
      if (!offering || offering.trainerSkillId !== existing.trainerSkillId || offering.trainingMode !== nextMode) {
        throw new BadRequestError('Selected offering must belong to you and match rule skill & mode');
      }
    }

    if (nextActive) {
      const otherActive = await availabilityRepository.listActiveRulesByTrainer(profile.id, ruleId);
      const conflict = findConflictingRule(
        {
          id: ruleId,
          trainerSkillId: existing.trainerSkillId,
          trainingMode: nextMode,
          daysOfWeek: nextDays,
          startTime: nextStart,
          endTime: nextEnd,
          timeZone: nextTz,
          effectiveStartDate: nextEffStart,
          effectiveEndDate: nextEffEnd,
        },
        otherActive.map((r) => ({
          id: r.id,
          trainerSkillId: r.trainerSkillId,
          skillName: r.trainerSkill.skill.name,
          trainingMode: r.trainingMode,
          daysOfWeek: r.daysOfWeek,
          startTime: r.startTime,
          endTime: r.endTime,
          timeZone: r.timeZone,
          effectiveStartDate: formatUtcDateOnly(r.effectiveStartDate),
          effectiveEndDate: formatUtcDateOnly(r.effectiveEndDate),
        })),
      );
      if (conflict) {
        throw new ConflictError(
          `Schedule conflict with ${conflict.conflictingSkillName} (${conflict.conflictingTrainingMode}) ${conflict.conflictingStartTime}–${conflict.conflictingEndTime} ${conflict.conflictingTimeZone} on ${conflict.sampleConflictDate}`,
          conflict,
        );
      }
    }

    const blockedDates = await availabilityRepository.listBlockedDatesByTrainer(profile.id);

    const updated = await availabilityRepository.updateRuleWithSlots(
      ruleId,
      {
        ...(nextOfferingId !== existing.trainingOfferingId
          ? {
              trainingOffering: nextOfferingId
                ? { connect: { id: nextOfferingId } }
                : { disconnect: true },
            }
          : {}),
        trainingMode: nextMode,
        daysOfWeek: nextDays,
        startTime: nextStart,
        endTime: nextEnd,
        timeZone: nextTz,
        sessionDurationMinutes: nextDuration,
        capacity: nextCapacity,
        effectiveStartDate: parseUtcDateOnly(nextEffStart),
        effectiveEndDate: parseUtcDateOnly(nextEffEnd),
        isActive: nextActive,
        notes: payload.notes !== undefined ? payload.notes : existing.notes,
      },
      () =>
        buildSlotsForRule(
          {
            id: ruleId,
            trainerProfileId: profile.id,
            trainerSkillId: existing.trainerSkillId,
            trainingOfferingId: nextOfferingId,
            trainingMode: nextMode,
            daysOfWeek: nextDays,
            startTime: nextStart,
            endTime: nextEnd,
            timeZone: nextTz,
            sessionDurationMinutes: nextDuration,
            capacity: nextCapacity,
            effectiveStartDate: nextEffStart,
            effectiveEndDate: nextEffEnd,
          },
          blockedDates,
        ),
      nextActive,
    );

    await recalculateProfileCompletion(profile.id);
    return toAvailabilityRuleDto(updated);
  },

  async deleteRule(userId: string, ruleId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const existing = await availabilityRepository.findOwnedRule(ruleId, profile.id);
    if (!existing) {
      throw new NotFoundError('Availability rule not found');
    }

    const bookedCount = await availabilityRepository.countBookedFutureSlotsForRule(ruleId);
    if (bookedCount > 0) {
      throw new ConflictError(
        'Cannot delete rule with booked future seats; deactivate the rule instead',
      );
    }

    await availabilityRepository.deleteRule(ruleId);
    await recalculateProfileCompletion(profile.id);
    return { deleted: true };
  },

  async listMySlots(userId: string, filter: Omit<SlotsFilter, 'trainerProfileId'>) {
    const profile = await getTrainerProfileOrThrow(userId);
    const [{ items, total }, blockedDates] = await Promise.all([
      availabilityRepository.findSlots({ ...filter, trainerProfileId: profile.id }),
      availabilityRepository.listBlockedDatesByTrainer(profile.id),
    ]);

    const visible = items.filter((slot) => {
      const slotDateStr = formatUtcDateOnly(slot.slotDate);
      return !isSlotBlockedByDates(
        slotDateStr,
        parseTimeToMinutes(slot.startTime),
        parseTimeToMinutes(slot.endTime),
        blockedDates,
      );
    });

    return {
      items: visible.map(toAvailabilitySlotDto),
      total,
    };
  },

  async listMyBlockedDates(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    const rows = await availabilityRepository.listBlockedDatesByTrainer(profile.id);
    return rows.map(toBlockedDateDto);
  },

  async createBlockedDate(userId: string, payload: CreateBlockedDateInput) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const created = await availabilityRepository.createBlockedDate(profile.id, payload);
    await syncTrainerSlotsWithBlocks(profile.id);
    return toBlockedDateDto(created);
  },

  async deleteBlockedDate(userId: string, blockedDateId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const existing = await availabilityRepository.findOwnedBlockedDate(blockedDateId, profile.id);
    if (!existing) {
      throw new NotFoundError('Blocked date entry not found');
    }

    await availabilityRepository.deleteBlockedDate(blockedDateId);
    await syncTrainerSlotsWithBlocks(profile.id);
    return { deleted: true };
  },

  async listAdminRules(filter: AdminAvailabilityFilter) {
    const { items, total } = await availabilityRepository.findManyRulesAdmin(filter);
    return {
      items: items.map(toAdminAvailabilityRuleDto),
      total,
    };
  },

  async listAdminSlots(filter: SlotsFilter) {
    const { items, total } = await availabilityRepository.findSlots(filter);
    return {
      items: items.map(toAdminAvailabilitySlotDto),
      total,
    };
  },

  async listAdminBlockedDates(filter: AdminBlockedDatesFilter = {}) {
    const rows = await availabilityRepository.listAllBlockedDatesAdmin(filter);
    return rows.map(toAdminBlockedDateDto);
  },

  async detectAdminScheduleConflicts(
    filter: AdminConflictsFilter = {},
  ): Promise<AdminScheduleConflictDto[]> {
    if (
      (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) ||
      (filter.fromTime && filter.toTime && filter.fromTime >= filter.toTime)
    ) {
      return [];
    }

    const allRules = await availabilityRepository.listAllActiveRulesAdmin();
    const q = filter.search?.trim().toLowerCase();
    const filtered = allRules.filter((r) => {
      if (filter.trainerProfileId && r.trainerProfileId !== filter.trainerProfileId) return false;
      if (filter.skillId && r.trainerSkill.skillId !== filter.skillId) return false;
      if (filter.trainingMode && r.trainingMode !== filter.trainingMode) return false;
      if (filter.fromDate && formatUtcDateOnly(r.effectiveEndDate) < filter.fromDate) return false;
      if (filter.toDate && formatUtcDateOnly(r.effectiveStartDate) > filter.toDate) return false;
      if (filter.fromTime && r.endTime <= filter.fromTime) return false;
      if (filter.toTime && r.startTime >= filter.toTime) return false;
      if (q) {
        const hay = `${r.trainerProfile.user.fullName} ${r.trainerProfile.user.email} ${r.trainerSkill.skill.name} ${r.trainingOffering?.title ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const byTrainer = new Map<string, AdminRuleWithRelations[]>();
    for (const r of filtered) {
      const list = byTrainer.get(r.trainerProfileId) ?? [];
      list.push(r);
      byTrainer.set(r.trainerProfileId, list);
    }

    const conflicts: AdminScheduleConflictDto[] = [];
    for (const [, rules] of byTrainer.entries()) {
      for (let i = 0; i < rules.length; i += 1) {
        for (let j = i + 1; j < rules.length; j += 1) {
          const a = rules[i];
          const b = rules[j];
          const conflictDate = rulesConflict(
            {
              id: a.id,
              trainerSkillId: a.trainerSkillId,
              skillName: a.trainerSkill.skill.name,
              trainingMode: a.trainingMode,
              daysOfWeek: a.daysOfWeek,
              startTime: a.startTime,
              endTime: a.endTime,
              timeZone: a.timeZone,
              effectiveStartDate: formatUtcDateOnly(a.effectiveStartDate),
              effectiveEndDate: formatUtcDateOnly(a.effectiveEndDate),
            },
            {
              id: b.id,
              trainerSkillId: b.trainerSkillId,
              skillName: b.trainerSkill.skill.name,
              trainingMode: b.trainingMode,
              daysOfWeek: b.daysOfWeek,
              startTime: b.startTime,
              endTime: b.endTime,
              timeZone: b.timeZone,
              effectiveStartDate: formatUtcDateOnly(b.effectiveStartDate),
              effectiveEndDate: formatUtcDateOnly(b.effectiveEndDate),
            },
          );

          if (conflictDate) {
            conflicts.push({
              trainerProfileId: a.trainerProfileId,
              trainerName: a.trainerProfile.user.fullName,
              trainerEmail: a.trainerProfile.user.email,
              ruleA: toAdminAvailabilityRuleDto(a),
              ruleB: toAdminAvailabilityRuleDto(b),
              sampleConflictDate: conflictDate,
            });
          }
        }
      }
    }

    return conflicts;
  },

  async setAdminRuleStatus(
    ruleId: string,
    isActive: boolean,
    notes: string | null | undefined,
    adminUserId: string,
  ) {
    const existing = await availabilityRepository.findRuleById(ruleId);
    if (!existing) {
      throw new NotFoundError('Availability rule not found');
    }

    if (isActive) {
      const activeOthers = await availabilityRepository.listActiveRulesByTrainer(
        existing.trainerProfileId,
        ruleId,
      );
      const conflict = findConflictingRule(
        {
          id: ruleId,
          trainerSkillId: existing.trainerSkillId,
          trainingMode: existing.trainingMode,
          daysOfWeek: existing.daysOfWeek,
          startTime: existing.startTime,
          endTime: existing.endTime,
          timeZone: existing.timeZone,
          effectiveStartDate: formatUtcDateOnly(existing.effectiveStartDate),
          effectiveEndDate: formatUtcDateOnly(existing.effectiveEndDate),
        },
        activeOthers.map((r) => ({
          id: r.id,
          trainerSkillId: r.trainerSkillId,
          skillName: r.trainerSkill.skill.name,
          trainingMode: r.trainingMode,
          daysOfWeek: r.daysOfWeek,
          startTime: r.startTime,
          endTime: r.endTime,
          timeZone: r.timeZone,
          effectiveStartDate: formatUtcDateOnly(r.effectiveStartDate),
          effectiveEndDate: formatUtcDateOnly(r.effectiveEndDate),
        })),
      );
      if (conflict) {
        throw new ConflictError(
          `Cannot activate rule due to schedule conflict with ${conflict.conflictingSkillName} on ${conflict.sampleConflictDate}`,
          conflict,
        );
      }
    }

    const blockedDates = await availabilityRepository.listBlockedDatesByTrainer(
      existing.trainerProfileId,
    );

    await availabilityRepository.updateRuleWithSlots(
      ruleId,
      {
        isActive,
        ...(notes !== undefined ? { notes } : {}),
      },
      () =>
        buildSlotsForRule(
          {
            id: existing.id,
            trainerProfileId: existing.trainerProfileId,
            trainerSkillId: existing.trainerSkillId,
            trainingOfferingId: existing.trainingOfferingId,
            trainingMode: existing.trainingMode,
            daysOfWeek: existing.daysOfWeek,
            startTime: existing.startTime,
            endTime: existing.endTime,
            timeZone: existing.timeZone,
            sessionDurationMinutes: existing.sessionDurationMinutes,
            capacity: existing.capacity,
            effectiveStartDate: formatUtcDateOnly(existing.effectiveStartDate),
            effectiveEndDate: formatUtcDateOnly(existing.effectiveEndDate),
          },
          blockedDates,
        ),
      isActive,
    );

    await availabilityRepository.createAdminAuditLog(
      adminUserId,
      isActive ? 'AVAILABILITY_RULE_ACTIVATED' : 'AVAILABILITY_RULE_DEACTIVATED',
      'TrainerAvailability',
      ruleId,
      { isActive, notes: notes ?? null },
    );

    await recalculateProfileCompletion(existing.trainerProfileId);
    const refreshed = await availabilityRepository.findRuleById(ruleId);
    return toAdminAvailabilityRuleDto(refreshed!);
  },
};
