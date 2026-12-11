import { TrainerDashboardSummaryDto } from './dashboard.dto';
import { TrainerDashboardSummaryRecord } from './dashboard.types';

export function toTrainerDashboardDto(
  record: TrainerDashboardSummaryRecord,
): TrainerDashboardSummaryDto {
  return { ...record };
}

