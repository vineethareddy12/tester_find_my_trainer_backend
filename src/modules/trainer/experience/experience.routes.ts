import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { trainerExperienceController } from './experience.controller';
import {
  createExperienceSchema,
  experienceIdSchema,
  updateExperienceSchema,
} from './experience.validation';

export const trainerExperienceRouter = Router();

trainerExperienceRouter.get('/experience', authorizePermissions('trainer.profile.view'), asyncHandler(trainerExperienceController.list));
trainerExperienceRouter.post('/experience', authorizePermissions('trainer.profile.update'), validateRequest(createExperienceSchema), asyncHandler(trainerExperienceController.create));
trainerExperienceRouter.patch('/experience/:id', authorizePermissions('trainer.profile.update'), validateRequest(updateExperienceSchema), asyncHandler(trainerExperienceController.update));
trainerExperienceRouter.delete('/experience/:id', authorizePermissions('trainer.profile.update'), validateRequest(experienceIdSchema), asyncHandler(trainerExperienceController.remove));
