import { Request, Response } from 'express';
import { CorporateRequestStatus, CorporateShortlistStatus } from '@prisma/client';
import { asyncHandler } from '../../middleware/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../common/responses';
import { DEFAULT_LIMIT, DEFAULT_PAGE } from './corporate.constants';
import { corporateService } from './corporate.service';

export const corporateController = {
  createRequest: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.createRequest(req.user!.id, req.body);
    sendSuccess(res, data, 'Corporate training request submitted successfully', 201);
  }),

  listApplicantRequests: asyncHandler(async (req: Request, res: Response) => {
    const page = Number(req.query.page) || DEFAULT_PAGE;
    const limit = Number(req.query.limit) || DEFAULT_LIMIT;
    const status = req.query.status as CorporateRequestStatus | undefined;
    const search = req.query.search as string | undefined;

    const { items, total } = await corporateService.listApplicantRequests(req.user!.id, {
      page,
      limit,
      status,
      search,
    });
    sendSuccess(
      res,
      items,
      'Corporate training requests loaded',
      200,
      buildPaginationMeta(page, limit, total),
    );
  }),

  getApplicantRequestDetail: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.getApplicantRequestDetail(String(req.params.id), req.user!.id);
    sendSuccess(res, data, 'Corporate training request details loaded');
  }),

  decideQuotation: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.decideQuotation(String(req.params.quoteId), req.user!.id, req.body);
    sendSuccess(res, data, `Quotation ${req.body.decision === 'ACCEPT' ? 'accepted' : 'declined'} successfully`);
  }),

  listTrainerInquiries: asyncHandler(async (req: Request, res: Response) => {
    const page = Number(req.query.page) || DEFAULT_PAGE;
    const limit = Number(req.query.limit) || DEFAULT_LIMIT;
    const status = req.query.status as CorporateShortlistStatus | undefined;

    const { items, total } = await corporateService.listTrainerInquiries(req.user!.id, {
      page,
      limit,
      status,
    });
    sendSuccess(
      res,
      items,
      'Corporate trainer inquiries loaded',
      200,
      buildPaginationMeta(page, limit, total),
    );
  }),

  respondToTrainerInquiry: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.respondToTrainerInquiry(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    sendSuccess(res, data, 'Corporate inquiry response submitted to Admin');
  }),

  adminListOrganizations: asyncHandler(async (req: Request, res: Response) => {
    const page = Number(req.query.page) || DEFAULT_PAGE;
    const limit = Number(req.query.limit) || DEFAULT_LIMIT;
    const search = req.query.search as string | undefined;

    const { items, total } = await corporateService.adminListOrganizations(page, limit, search);
    sendSuccess(
      res,
      items,
      'Corporate organizations loaded',
      200,
      buildPaginationMeta(page, limit, total),
    );
  }),

  adminListRequests: asyncHandler(async (req: Request, res: Response) => {
    const page = Number(req.query.page) || DEFAULT_PAGE;
    const limit = Number(req.query.limit) || DEFAULT_LIMIT;
    const status = req.query.status as CorporateRequestStatus | undefined;
    const search = req.query.search as string | undefined;

    const { items, total } = await corporateService.adminListRequests({
      page,
      limit,
      status,
      search,
    });
    sendSuccess(
      res,
      items,
      'Corporate training requests loaded',
      200,
      buildPaginationMeta(page, limit, total),
    );
  }),

  adminGetRequestDetail: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.adminGetRequestDetail(String(req.params.id));
    sendSuccess(res, data, 'Corporate request details loaded');
  }),

  adminShortlistTrainers: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.adminShortlistTrainers(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    sendSuccess(res, data, 'Verified trainers shortlisted for corporate request');
  }),

  adminSendQuotation: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.adminSendQuotation(String(req.params.id), req.user!.id, req.body);
    sendSuccess(res, data, 'Corporate quotation generated and sent', 201);
  }),

  adminFinalizeBooking: asyncHandler(async (req: Request, res: Response) => {
    const data = await corporateService.adminFinalizeBooking(
      String(req.params.id),
      req.user!.id,
      req.body,
    );
    sendSuccess(res, data, 'Corporate booking confirmed and finalized');
  }),
};
