import { TrainingMode, TrainingType } from '@prisma/client';
import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../common/responses';
import { offeringsService } from './offerings.service';

export const offeringsController = {
  async getMyModes(req: Request, res: Response) {
    const data = await offeringsService.getMyModeSettings(req.user!.id);
    return sendSuccess(res, data, 'Training mode settings fetched');
  },

  async getTrainerTrainingConfig(_req: Request, res: Response) {
    const data = await offeringsService.getPlatformTrainingConfig();
    return sendSuccess(res, data, 'Platform training configuration fetched');
  },

  async updateMyModes(req: Request, res: Response) {
    const data = await offeringsService.updateMyModeSettings(req.user!.id, req.body);
    return sendSuccess(res, data, 'Training mode settings updated');
  },

  async listMyOfferings(req: Request, res: Response) {
    const data = await offeringsService.listMyOfferings(req.user!.id);
    return sendSuccess(res, data, 'Training offerings fetched');
  },

  async createMyOffering(req: Request, res: Response) {
    const data = await offeringsService.createOffering(req.user!.id, req.body);
    return sendSuccess(res, data, 'Training offering created', 201);
  },

  async updateMyOffering(req: Request, res: Response) {
    const data = await offeringsService.updateOffering(req.user!.id, String(req.params.id), req.body);
    return sendSuccess(res, data, 'Training offering updated');
  },

  async toggleMyOffering(req: Request, res: Response) {
    const data = await offeringsService.toggleOfferingStatus(
      req.user!.id,
      String(req.params.id),
      Boolean(req.body.isActive),
    );
    return sendSuccess(res, data, 'Offering status updated');
  },

  async deleteMyOffering(req: Request, res: Response) {
    const data = await offeringsService.deleteOffering(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Training offering deleted');
  },

  async listAdminOfferings(req: Request, res: Response) {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 12);
    const { items, total } = await offeringsService.listAdminOfferings({
      page,
      limit,
      search: req.query.search ? String(req.query.search) : undefined,
      trainingMode: req.query.trainingMode as TrainingMode | undefined,
      trainingType: req.query.trainingType as TrainingType | undefined,
      isActive:
        req.query.isActive !== undefined ? String(req.query.isActive) === 'true' : undefined,
      trainerProfileId: req.query.trainerProfileId ? String(req.query.trainerProfileId) : undefined,
    });
    return sendSuccess(
      res,
      items,
      'Platform offerings fetched',
      200,
      buildPaginationMeta(page, limit, total),
    );
  },

  async setAdminCompliance(req: Request, res: Response) {
    const data = await offeringsService.setAdminComplianceStatus(
      String(req.params.id),
      Boolean(req.body.isActive),
      req.body.complianceNotes,
      req.user!.id,
    );
    return sendSuccess(res, data, 'Offering compliance status updated');
  },

  async setAdminPricing(req: Request, res: Response) {
    const data = await offeringsService.setAdminDisplayPrice(
      String(req.params.id),
      req.body.adminDisplayPrice,
      req.body.currency,
      req.user!.id,
    );
    return sendSuccess(res, data, 'Offering applicant display price updated');
  },

  async getAdminTrainingConfig(_req: Request, res: Response) {
    const data = await offeringsService.getAdminTrainingConfig();
    return sendSuccess(res, data, 'Training configuration fetched');
  },

  async updateAdminTrainingConfig(req: Request, res: Response) {
    const data = await offeringsService.updateAdminTrainingConfig(req.body, req.user!.id);
    return sendSuccess(res, data, 'Training configuration saved');
  },
};
