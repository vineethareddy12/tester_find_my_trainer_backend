import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../../common/responses';
import { applicantProfileService } from './profile.service';
import { AdminApplicantsFilter } from './profile.types';

export const applicantProfileController = {
  async getMyProfile(req: Request, res: Response) {
    const data = await applicantProfileService.getMyProfile(req.user!.id);
    return sendSuccess(res, data, 'Applicant profile fetched');
  },

  async updateMyProfile(req: Request, res: Response) {
    const data = await applicantProfileService.updateMyProfile(req.user!.id, req.body);
    return sendSuccess(res, data, 'Applicant profile updated');
  },

  async adminListApplicants(req: Request, res: Response) {
    const filter = req.query as unknown as AdminApplicantsFilter;
    const { items, total } = await applicantProfileService.listAdminApplicants(filter);
    return sendSuccess(
      res,
      items,
      'Applicants fetched',
      200,
      buildPaginationMeta(filter.page, filter.limit, total),
    );
  },

  async adminGetApplicantDetail(req: Request, res: Response) {
    const data = await applicantProfileService.getAdminApplicantDetail(String(req.params.id));
    return sendSuccess(res, data, 'Applicant details fetched');
  },

  async adminUpdateApplicantStatus(req: Request, res: Response) {
    const data = await applicantProfileService.updateAdminApplicantStatus(
      String(req.params.id),
      req.body.status,
      req.user!.id,
      req.body.reason,
    );
    return sendSuccess(res, data, 'Applicant status updated');
  },
};
