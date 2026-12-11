import { NotFoundError } from '../../../common/errors';
import { toTrainerDashboardDto } from './dashboard.mapper';
import { trainerDashboardRepository } from './dashboard.repository';
import { SaveTrainerOnboardingPreferencesInput } from './dashboard.types';

export const trainerDashboardService = {
  async getSummary(userId: string) {
    const summary = await trainerDashboardRepository.findSummaryByUserId(userId);
    if (!summary) throw new NotFoundError('Trainer profile not found');
    return toTrainerDashboardDto(summary);
  },

  async saveOnboardingPreferences(userId: string, input: SaveTrainerOnboardingPreferencesInput) {
    const updated = await trainerDashboardRepository.saveOnboardingPreferences(userId, input);
    return {
      ...updated,
      expectedFee: updated.expectedFee !== null ? Number(updated.expectedFee) : null,
    };
  },
};

