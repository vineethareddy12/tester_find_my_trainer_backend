import { ApprovalStatus, TrainingType } from '@prisma/client';
import { BadRequestError, NotFoundError } from '../../common/errors';
import {
  getTrainerProfileOrThrow,
  recalculateProfileCompletion,
  requireApprovedTrainerAccount,
  requireEditableTrainerAccount,
} from '../trainer/trainer.shared';
import { OFFERINGS_CONSTANTS } from './offerings.constants';
import { toAdminOfferingDto, toModeSettingDto, toOfferingDto } from './offerings.mapper';
import { offeringsRepository } from './offerings.repository';
import {
  AdminOfferingsFilter,
  CreateOfferingInput,
  PlatformTrainingConfig,
  UpdateOfferingInput,
  UpsertModeSettingsInput,
} from './offerings.types';

async function loadTrainingConfig(): Promise<PlatformTrainingConfig> {
  const row = await offeringsRepository.getTrainingConfigSetting();
  if (!row || !row.value || typeof row.value !== 'object') {
    return {
      supportedModes: [],
      defaultPlatforms: [],
      defaultTimeZone: OFFERINGS_CONSTANTS.DEFAULT_TIMEZONE,
      supportedCurrencies: [],
      minOfferingPrice: 0,
      batchPresets: {},
      pricingNote: '',
    };
  }
  const saved = row.value as Partial<PlatformTrainingConfig>;
  return {
    supportedModes: Array.isArray(saved.supportedModes) ? saved.supportedModes : [],
    defaultPlatforms: Array.isArray(saved.defaultPlatforms) ? saved.defaultPlatforms : [],
    defaultTimeZone:
      typeof saved.defaultTimeZone === 'string' && saved.defaultTimeZone
        ? saved.defaultTimeZone
        : OFFERINGS_CONSTANTS.DEFAULT_TIMEZONE,
    supportedCurrencies: Array.isArray(saved.supportedCurrencies) ? saved.supportedCurrencies : [],
    minOfferingPrice: typeof saved.minOfferingPrice === 'number' ? saved.minOfferingPrice : 0,
    batchPresets:
      saved.batchPresets && typeof saved.batchPresets === 'object' ? saved.batchPresets : {},
    pricingNote: typeof saved.pricingNote === 'string' ? saved.pricingNote : '',
  };
}

function validateBatchSizes(
  trainingType: TrainingType,
  minBatchSize: number,
  maxBatchSize: number,
  config: PlatformTrainingConfig,
): void {
  if (minBatchSize < 1 || maxBatchSize < 1) {
    throw new BadRequestError('Batch capacity must be at least 1 seat');
  }
  if (minBatchSize > maxBatchSize) {
    throw new BadRequestError('Minimum batch size cannot exceed maximum batch size');
  }

  const oneToOnePreset = config.batchPresets?.ONE_TO_ONE;
  if (trainingType === TrainingType.ONE_TO_ONE && !oneToOnePreset?.editable) {
    if (minBatchSize !== 1 || maxBatchSize !== 1) {
      throw new BadRequestError(
        'ONE_TO_ONE offerings must have minBatchSize = 1 and maxBatchSize = 1 under current platform settings',
      );
    }
  }
}

export const offeringsService = {
  async getMyModeSettings(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    const row = await offeringsRepository.findModeSettingsByTrainer(profile.id);
    return toModeSettingDto(profile.id, row, profile.city);
  },

  async updateMyModeSettings(userId: string, payload: UpsertModeSettingsInput) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const cities =
      payload.offlineCities && payload.offlineCities.length > 0
        ? payload.offlineCities
        : payload.offlineCity
          ? [payload.offlineCity]
          : profile.city
            ? [profile.city]
            : [];

    if (payload.onlineEnabled && payload.onlinePlatforms.length === 0) {
      throw new BadRequestError('Select at least one meeting platform when Online mode is enabled');
    }
    if (payload.offlineEnabled && cities.length === 0) {
      throw new BadRequestError('Select or add at least one teaching city when Offline mode is enabled');
    }

    const saved = await offeringsRepository.upsertModeSettings(profile.id, {
      ...payload,
      offlineCities: cities,
      offlineCity: cities[0] ?? null,
      maxTravelDistanceKm: payload.travelAvailable ? payload.maxTravelDistanceKm ?? 15 : null,
    });
    await recalculateProfileCompletion(profile.id);
    return toModeSettingDto(profile.id, saved, profile.city);
  },

  async listMyOfferings(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    const rows = await offeringsRepository.listByTrainer(profile.id);
    return rows.map(toOfferingDto);
  },

  async createOffering(userId: string, payload: CreateOfferingInput) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const ownedSkill = await offeringsRepository.findOwnedTrainerSkill(
      payload.trainerSkillId,
      profile.id,
    );
    if (!ownedSkill) {
      throw new BadRequestError('Selected skill does not belong to your trainer profile');
    }
    const hasDemo = ownedSkill.demoVideos.some((d) => d.reviewStatus !== ApprovalStatus.REJECTED);
    if (!hasDemo) {
      throw new BadRequestError(
        `Please upload a demo video for "${ownedSkill.skill.name}" under Demo Videos before creating a training offering.`,
      );
    }

    const config = await loadTrainingConfig();
    validateBatchSizes(payload.trainingType, payload.minBatchSize, payload.maxBatchSize, config);

    const created = await offeringsRepository.createOffering(
      profile.id,
      payload,
      ownedSkill.skill.name,
    );
    await recalculateProfileCompletion(profile.id);
    return toOfferingDto(created);
  },

  async updateOffering(userId: string, offeringId: string, payload: UpdateOfferingInput) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const existing = await offeringsRepository.findOwnedOffering(offeringId, profile.id);
    if (!existing) {
      throw new NotFoundError('Training offering not found');
    }

    const nextType = payload.trainingType ?? existing.trainingType;
    const nextMin = payload.minBatchSize ?? existing.minBatchSize;
    const nextMax = payload.maxBatchSize ?? existing.maxBatchSize;
    const config = await loadTrainingConfig();
    validateBatchSizes(nextType, nextMin, nextMax, config);

    const updated = await offeringsRepository.updateOffering(offeringId, payload);
    await recalculateProfileCompletion(profile.id);
    return toOfferingDto(updated);
  },

  async toggleOfferingStatus(userId: string, offeringId: string, isActive: boolean) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const existing = await offeringsRepository.findOwnedOffering(offeringId, profile.id);
    if (!existing) {
      throw new NotFoundError('Training offering not found');
    }

    const updated = await offeringsRepository.updateOffering(offeringId, { isActive });
    await recalculateProfileCompletion(profile.id);
    return toOfferingDto(updated);
  },

  async deleteOffering(userId: string, offeringId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireApprovedTrainerAccount(profile.accountStatus);

    const existing = await offeringsRepository.findOwnedOffering(offeringId, profile.id);
    if (!existing) {
      throw new NotFoundError('Training offering not found');
    }

    await offeringsRepository.deleteOffering(offeringId);
    await recalculateProfileCompletion(profile.id);
    return { deleted: true };
  },

  async listAdminOfferings(filter: AdminOfferingsFilter) {
    const { items, total } = await offeringsRepository.findManyAdmin(filter);
    return {
      items: items.map(toAdminOfferingDto),
      total,
    };
  },

  async setAdminComplianceStatus(
    offeringId: string,
    isActive: boolean,
    complianceNotes: string | null | undefined,
    adminUserId: string,
  ) {
    const existing = await offeringsRepository.findOfferingById(offeringId);
    if (!existing) {
      throw new NotFoundError('Training offering not found');
    }

    const updated = await offeringsRepository.updateCompliance(
      offeringId,
      isActive,
      complianceNotes,
      adminUserId,
    );
    await recalculateProfileCompletion(existing.trainerProfileId);
    return toAdminOfferingDto(updated);
  },

  async setAdminDisplayPrice(
    offeringId: string,
    adminDisplayPrice: number | null,
    currency: string | undefined,
    adminUserId: string,
  ) {
    const existing = await offeringsRepository.findOfferingById(offeringId);
    if (!existing) {
      throw new NotFoundError('Training offering not found');
    }
    const updated = await offeringsRepository.updateAdminDisplayPrice(
      offeringId,
      adminDisplayPrice,
      currency,
      adminUserId,
    );
    return toAdminOfferingDto(updated);
  },

  async getPlatformTrainingConfig() {
    return loadTrainingConfig();
  },

  async getAdminTrainingConfig() {
    const [config, categoriesSummary] = await Promise.all([
      loadTrainingConfig(),
      offeringsRepository.getCategoryOfferingsSummary(),
    ]);
    return { config, categoriesSummary };
  },

  async updateAdminTrainingConfig(config: PlatformTrainingConfig, adminUserId: string) {
    for (const [typeKey, preset] of Object.entries(config.batchPresets)) {
      if (preset.min > preset.max) {
        throw new BadRequestError(`Invalid capacity preset for ${typeKey}: min cannot exceed max`);
      }
    }
    await offeringsRepository.saveTrainingConfigSetting(config, adminUserId);
    return this.getAdminTrainingConfig();
  },
};
