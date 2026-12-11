import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { trainerProfileController } from './profile.controller';
import {
  addTrainerDocumentSchema,
  documentIdParamSchema,
  updateTrainerProfileSchema,
} from './profile.validation';

export const trainerProfileRouter = Router();

trainerProfileRouter.get(
  '/profile',
  authorizePermissions('trainer.profile.view'),
  asyncHandler(trainerProfileController.getProfile),
);

trainerProfileRouter.patch(
  '/profile',
  authorizePermissions('trainer.profile.update'),
  validateRequest(updateTrainerProfileSchema),
  asyncHandler(trainerProfileController.updateProfile),
);

trainerProfileRouter.post(
  '/profile/documents',
  authorizePermissions('trainer.profile.update'),
  validateRequest(addTrainerDocumentSchema),
  asyncHandler(trainerProfileController.addDocument),
);

trainerProfileRouter.delete(
  '/profile/documents/:id',
  authorizePermissions('trainer.profile.update'),
  validateRequest(documentIdParamSchema),
  asyncHandler(trainerProfileController.deleteDocument),
);
