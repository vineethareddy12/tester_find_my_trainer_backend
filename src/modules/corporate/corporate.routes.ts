import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorizePermissions } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { corporateController } from './corporate.controller';
import {
  corporateIdParamSchema,
  createCorporateRequestSchema,
  createQuotationSchema,
  finalizeCorporateBookingSchema,
  listCorporateRequestsQuerySchema,
  quotationDecisionSchema,
  shortlistTrainersSchema,
  trainerCorporateResponseSchema,
  trainerInquiriesQuerySchema,
} from './corporate.validation';

export const corporateApplicantRouter = Router();
corporateApplicantRouter.use(authenticate);

corporateApplicantRouter.post(
  '/requests',
  authorizePermissions('applicant.corporate.manage'),
  validateRequest(createCorporateRequestSchema),
  corporateController.createRequest,
);

corporateApplicantRouter.get(
  '/requests',
  authorizePermissions('applicant.corporate.manage'),
  validateRequest(listCorporateRequestsQuerySchema),
  corporateController.listApplicantRequests,
);

corporateApplicantRouter.get(
  '/requests/:id',
  authorizePermissions('applicant.corporate.manage'),
  validateRequest(corporateIdParamSchema),
  corporateController.getApplicantRequestDetail,
);

corporateApplicantRouter.post(
  '/quotations/:quoteId/decision',
  authorizePermissions('applicant.corporate.manage'),
  validateRequest(quotationDecisionSchema),
  corporateController.decideQuotation,
);

export const trainerCorporateRouter = Router();
trainerCorporateRouter.get(
  '/corporate-inquiries',
  authorizePermissions('trainer.bookings.view'),
  validateRequest(trainerInquiriesQuerySchema),
  corporateController.listTrainerInquiries,
);

trainerCorporateRouter.post(
  '/corporate-inquiries/:id/respond',
  authorizePermissions('trainer.bookings.respond'),
  validateRequest(trainerCorporateResponseSchema),
  corporateController.respondToTrainerInquiry,
);

export const adminCorporateRouter = Router();
adminCorporateRouter.get(
  '/corporate/organizations',
  authorizePermissions('admin.corporate.manage'),
  validateRequest(listCorporateRequestsQuerySchema),
  corporateController.adminListOrganizations,
);

adminCorporateRouter.get(
  '/corporate/requests',
  authorizePermissions('admin.corporate.manage'),
  validateRequest(listCorporateRequestsQuerySchema),
  corporateController.adminListRequests,
);

adminCorporateRouter.get(
  '/corporate/requests/:id',
  authorizePermissions('admin.corporate.manage'),
  validateRequest(corporateIdParamSchema),
  corporateController.adminGetRequestDetail,
);

adminCorporateRouter.post(
  '/corporate/requests/:id/shortlist',
  authorizePermissions('admin.corporate.manage'),
  validateRequest(shortlistTrainersSchema),
  corporateController.adminShortlistTrainers,
);

adminCorporateRouter.post(
  '/corporate/requests/:id/quotations',
  authorizePermissions('admin.corporate.manage'),
  validateRequest(createQuotationSchema),
  corporateController.adminSendQuotation,
);

adminCorporateRouter.post(
  '/corporate/requests/:id/finalize',
  authorizePermissions('admin.corporate.manage'),
  validateRequest(finalizeCorporateBookingSchema),
  corporateController.adminFinalizeBooking,
);
