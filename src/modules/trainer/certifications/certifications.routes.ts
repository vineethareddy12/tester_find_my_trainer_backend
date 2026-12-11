import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { trainerCertificationsController } from './certifications.controller';
import {
  certificationIdSchema,
  createCertificationSchema,
  updateCertificationSchema,
} from './certifications.validation';

export const trainerCertificationsRouter = Router();

trainerCertificationsRouter.get('/certifications', authorizePermissions('trainer.profile.view'), asyncHandler(trainerCertificationsController.list));
trainerCertificationsRouter.post('/certifications', authorizePermissions('trainer.profile.update'), validateRequest(createCertificationSchema), asyncHandler(trainerCertificationsController.create));
trainerCertificationsRouter.patch('/certifications/:id', authorizePermissions('trainer.profile.update'), validateRequest(updateCertificationSchema), asyncHandler(trainerCertificationsController.update));
trainerCertificationsRouter.delete('/certifications/:id', authorizePermissions('trainer.profile.update'), validateRequest(certificationIdSchema), asyncHandler(trainerCertificationsController.remove));
