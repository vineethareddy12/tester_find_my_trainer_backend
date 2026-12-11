import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { TRAINER_DASHBOARD_CONSTANTS } from './dashboard.constants';
import { trainerDashboardController } from './dashboard.controller';

const onboardingPreferencesSchema = z.object({
  body: z.object({
    expectedFee: z.number().finite().nonnegative('Expected fee cannot be negative'),
    expectedCurrency: z.string().trim().min(2).max(10).default('INR'),
    preferredModes: z.array(z.string().trim().min(1)).min(1, 'Select at least one training mode'),
    preferredBatches: z.array(z.string().trim().min(1)).min(1, 'Select at least one batch format'),
    availableFromMonth: z.string().trim().min(4, 'Select start month/year'),
    availableToMonth: z.string().trim().min(4, 'Select end month/year'),
  }),
});

export const trainerDashboardRouter = Router();

/**
 * @openapi
 * /trainer/dashboard:
 *   get:
 *     tags: ["8. Trainer Onboarding & Skills (TRAINER Only)"]
 *     summary: "[TRAINER Only] Get trainer dashboard summary and onboarding status"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: Trainer dashboard summary } }
 */
trainerDashboardRouter.get(
  '/dashboard',
  authorizePermissions(TRAINER_DASHBOARD_CONSTANTS.PERMISSION_VIEW),
  asyncHandler(trainerDashboardController.getSummary),
);

/**
 * @openapi
 * /trainer/onboarding-preferences:
 *   post:
 *     tags: ["8. Trainer Onboarding & Skills (TRAINER Only)"]
 *     summary: "[TRAINER Only] Save trainer login onboarding fee, modes, batches & availability window"
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [expectedFee, expectedCurrency, preferredModes, preferredBatches, availableFromMonth, availableToMonth]
 *             properties:
 *               expectedFee: { type: number }
 *               expectedCurrency: { type: string, example: "INR" }
 *               preferredModes: { type: array, items: { type: string } }
 *               preferredBatches: { type: array, items: { type: string } }
 *               availableFromMonth: { type: string, example: "2026-12" }
 *               availableToMonth: { type: string, example: "2027-12" }
 *     responses: { 200: { description: Onboarding preferences saved } }
 */
trainerDashboardRouter.post(
  '/onboarding-preferences',
  authorizePermissions(TRAINER_DASHBOARD_CONSTANTS.PERMISSION_VIEW),
  validateRequest(onboardingPreferencesSchema),
  asyncHandler(trainerDashboardController.saveOnboardingPreferences),
);

