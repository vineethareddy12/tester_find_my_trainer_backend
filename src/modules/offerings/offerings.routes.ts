import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authorizePermissions } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { OFFERINGS_CONSTANTS } from './offerings.constants';
import { offeringsController } from './offerings.controller';
import {
  adminComplianceToggleSchema,
  adminListOfferingsQuerySchema,
  adminOfferingPricingSchema,
  createOfferingSchema,
  offeringIdParamSchema,
  toggleOfferingSchema,
  updateOfferingSchema,
  updateTrainingConfigSchema,
  upsertModeSettingsSchema,
} from './offerings.validation';

export const trainerOfferingsRouter = Router();
trainerOfferingsRouter.use(authorizePermissions(OFFERINGS_CONSTANTS.PERMISSION_TRAINER_MANAGE));

/**
 * @openapi
 * /trainer/training-config:
 *   get:
 *     tags: ["9. Training Management Config (ADMIN & TRAINER)"]
 *     summary: "[TRAINER Only] Fetch Admin-configured delivery modes, platforms, currencies & batch presets"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: Platform training configuration } }
 */
trainerOfferingsRouter.get('/training-config', asyncHandler(offeringsController.getTrainerTrainingConfig));
trainerOfferingsRouter.get('/modes', asyncHandler(offeringsController.getMyModes));
trainerOfferingsRouter.put('/modes', validateRequest(upsertModeSettingsSchema), asyncHandler(offeringsController.updateMyModes));

trainerOfferingsRouter.get('/offerings', asyncHandler(offeringsController.listMyOfferings));
trainerOfferingsRouter.post('/offerings', validateRequest(createOfferingSchema), asyncHandler(offeringsController.createMyOffering));
trainerOfferingsRouter.patch('/offerings/:id', validateRequest(updateOfferingSchema), asyncHandler(offeringsController.updateMyOffering));
trainerOfferingsRouter.patch('/offerings/:id/toggle', validateRequest(toggleOfferingSchema), asyncHandler(offeringsController.toggleMyOffering));
trainerOfferingsRouter.delete('/offerings/:id', validateRequest(offeringIdParamSchema), asyncHandler(offeringsController.deleteMyOffering));

export const adminOfferingsRouter = Router();
adminOfferingsRouter.use(['/offerings', '/training-config'], authorizePermissions(OFFERINGS_CONSTANTS.PERMISSION_ADMIN_MANAGE));

adminOfferingsRouter.get('/offerings', validateRequest(adminListOfferingsQuerySchema), asyncHandler(offeringsController.listAdminOfferings));
adminOfferingsRouter.patch('/offerings/:id/compliance', validateRequest(adminComplianceToggleSchema), asyncHandler(offeringsController.setAdminCompliance));
adminOfferingsRouter.patch('/offerings/:id/pricing', validateRequest(adminOfferingPricingSchema), asyncHandler(offeringsController.setAdminPricing));
/**
 * @openapi
 * /admin/training-config:
 *   get:
 *     tags: ["9. Training Management Config (ADMIN & TRAINER)"]
 *     summary: "[ADMIN Only] Fetch platform training configuration and category adoption summary"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: Admin training configuration } }
 *   put:
 *     tags: ["9. Training Management Config (ADMIN & TRAINER)"]
 *     summary: "[ADMIN Only] Update platform training modes, platforms, batch sizes & pricing rules"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: Training configuration saved } }
 */
adminOfferingsRouter.get('/training-config', asyncHandler(offeringsController.getAdminTrainingConfig));
adminOfferingsRouter.put('/training-config', validateRequest(updateTrainingConfigSchema), asyncHandler(offeringsController.updateAdminTrainingConfig));
