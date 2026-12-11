import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authenticate } from '../../../middleware/authenticate';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { applicantProfileController } from './profile.controller';
import {
  adminApplicantIdParamSchema,
  adminListApplicantsSchema,
  adminUpdateApplicantStatusSchema,
  updateMyApplicantProfileSchema,
} from './profile.validation';

export const applicantMeProfileRouter = Router();

applicantMeProfileRouter.use(authenticate);
applicantMeProfileRouter.get(
  '/me/profile',
  authorizePermissions('applicant.dashboard.view'),
  asyncHandler(applicantProfileController.getMyProfile),
);
applicantMeProfileRouter.patch(
  '/me/profile',
  authorizePermissions('applicant.profile.update'),
  validateRequest(updateMyApplicantProfileSchema),
  asyncHandler(applicantProfileController.updateMyProfile),
);

export const adminApplicantsRouter = Router();

adminApplicantsRouter.get(
  '/applicants',
  authorizePermissions('admin.applicants.manage'),
  validateRequest(adminListApplicantsSchema),
  asyncHandler(applicantProfileController.adminListApplicants),
);

adminApplicantsRouter.get(
  '/applicants/:id',
  authorizePermissions('admin.applicants.manage'),
  validateRequest(adminApplicantIdParamSchema),
  asyncHandler(applicantProfileController.adminGetApplicantDetail),
);

adminApplicantsRouter.patch(
  '/applicants/:id/status',
  authorizePermissions('admin.applicants.manage'),
  validateRequest(adminUpdateApplicantStatusSchema),
  asyncHandler(applicantProfileController.adminUpdateApplicantStatus),
);
