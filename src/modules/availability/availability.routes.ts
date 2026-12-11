import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authorizePermissions } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { AVAILABILITY_CONSTANTS } from './availability.constants';
import { availabilityController } from './availability.controller';
import {
  adminListBlockedQuerySchema,
  adminListConflictsQuerySchema,
  adminListRulesQuerySchema,
  adminToggleRuleStatusSchema,
  availabilityIdParamSchema,
  createAvailabilityBatchSchema,
  createAvailabilityRuleSchema,
  createBlockedDateSchema,
  listSlotsQuerySchema,
  updateAvailabilityRuleSchema,
} from './availability.validation';

export const trainerAvailabilityRouter = Router();
trainerAvailabilityRouter.use(authorizePermissions(AVAILABILITY_CONSTANTS.PERMISSION_TRAINER_MANAGE));

trainerAvailabilityRouter.get('/availability', asyncHandler(availabilityController.listMyRules));
trainerAvailabilityRouter.post('/availability', validateRequest(createAvailabilityRuleSchema), asyncHandler(availabilityController.createMyRule));
trainerAvailabilityRouter.post('/availability/batch', validateRequest(createAvailabilityBatchSchema), asyncHandler(availabilityController.createMyRulesBatch));
trainerAvailabilityRouter.patch('/availability/:id', validateRequest(updateAvailabilityRuleSchema), asyncHandler(availabilityController.updateMyRule));
trainerAvailabilityRouter.delete('/availability/:id', validateRequest(availabilityIdParamSchema), asyncHandler(availabilityController.deleteMyRule));

trainerAvailabilityRouter.get('/slots', validateRequest(listSlotsQuerySchema), asyncHandler(availabilityController.listMySlots));

trainerAvailabilityRouter.get('/blocked-dates', asyncHandler(availabilityController.listMyBlockedDates));
trainerAvailabilityRouter.post('/blocked-dates', validateRequest(createBlockedDateSchema), asyncHandler(availabilityController.createMyBlockedDate));
trainerAvailabilityRouter.delete('/blocked-dates/:id', validateRequest(availabilityIdParamSchema), asyncHandler(availabilityController.deleteMyBlockedDate));

export const adminAvailabilityRouter = Router();
adminAvailabilityRouter.use('/availability', authorizePermissions(AVAILABILITY_CONSTANTS.PERMISSION_ADMIN_MANAGE));

adminAvailabilityRouter.get('/availability', validateRequest(adminListRulesQuerySchema), asyncHandler(availabilityController.listAdminRules));
adminAvailabilityRouter.get('/availability/slots', validateRequest(listSlotsQuerySchema), asyncHandler(availabilityController.listAdminSlots));
adminAvailabilityRouter.get('/availability/conflicts', validateRequest(adminListConflictsQuerySchema), asyncHandler(availabilityController.listAdminConflicts));
adminAvailabilityRouter.get('/availability/blocked-dates', validateRequest(adminListBlockedQuerySchema), asyncHandler(availabilityController.listAdminBlockedDates));
adminAvailabilityRouter.patch('/availability/rules/:id/status', validateRequest(adminToggleRuleStatusSchema), asyncHandler(availabilityController.setAdminRuleStatus));
