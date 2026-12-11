import { SlotStatus, TrainingMode } from '@prisma/client';
import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../common/responses';
import { availabilityService } from './availability.service';

export const availabilityController = {
  async listMyRules(req: Request, res: Response) {
    const data = await availabilityService.listMyRules(req.user!.id);
    return sendSuccess(res, data, 'Availability rules fetched');
  },

  async createMyRule(req: Request, res: Response) {
    const data = await availabilityService.createRule(req.user!.id, req.body);
    return sendSuccess(res, data, 'Availability schedule created', 201);
  },

  async createMyRulesBatch(req: Request, res: Response) {
    const data = await availabilityService.createRulesBatch(req.user!.id, req.body);
    return sendSuccess(
      res,
      data,
      `${data.length} availability schedule${data.length > 1 ? 's' : ''} created`,
      201,
    );
  },

  async updateMyRule(req: Request, res: Response) {
    const data = await availabilityService.updateRule(req.user!.id, String(req.params.id), req.body);
    return sendSuccess(res, data, 'Availability schedule updated');
  },

  async deleteMyRule(req: Request, res: Response) {
    const data = await availabilityService.deleteRule(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Availability rule deleted');
  },

  async listMySlots(req: Request, res: Response) {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    const { items, total } = await availabilityService.listMySlots(req.user!.id, {
      page,
      limit,
      trainerSkillId: req.query.trainerSkillId ? String(req.query.trainerSkillId) : undefined,
      trainingMode: req.query.trainingMode as TrainingMode | undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      fromTime: req.query.fromTime ? String(req.query.fromTime) : undefined,
      toTime: req.query.toTime ? String(req.query.toTime) : undefined,
      status: req.query.status as SlotStatus | undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    return sendSuccess(
      res,
      items,
      'Available slots fetched',
      200,
      buildPaginationMeta(page, limit, total),
    );
  },

  async listMyBlockedDates(req: Request, res: Response) {
    const data = await availabilityService.listMyBlockedDates(req.user!.id);
    return sendSuccess(res, data, 'Blocked dates fetched');
  },

  async createMyBlockedDate(req: Request, res: Response) {
    const data = await availabilityService.createBlockedDate(req.user!.id, req.body);
    return sendSuccess(res, data, 'Blocked date added', 201);
  },

  async deleteMyBlockedDate(req: Request, res: Response) {
    const data = await availabilityService.deleteBlockedDate(req.user!.id, String(req.params.id));
    return sendSuccess(res, data, 'Blocked date removed');
  },

  async listAdminRules(req: Request, res: Response) {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);
    const { items, total } = await availabilityService.listAdminRules({
      page,
      limit,
      trainerProfileId: req.query.trainerProfileId ? String(req.query.trainerProfileId) : undefined,
      skillId: req.query.skillId ? String(req.query.skillId) : undefined,
      trainingMode: req.query.trainingMode as TrainingMode | undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      fromTime: req.query.fromTime ? String(req.query.fromTime) : undefined,
      toTime: req.query.toTime ? String(req.query.toTime) : undefined,
      isActive: req.query.isActive !== undefined ? String(req.query.isActive) === 'true' : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    return sendSuccess(
      res,
      items,
      'Trainer availability rules fetched',
      200,
      buildPaginationMeta(page, limit, total),
    );
  },

  async listAdminSlots(req: Request, res: Response) {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    const { items, total } = await availabilityService.listAdminSlots({
      page,
      limit,
      trainerProfileId: req.query.trainerProfileId ? String(req.query.trainerProfileId) : undefined,
      skillId: req.query.skillId ? String(req.query.skillId) : undefined,
      trainingMode: req.query.trainingMode as TrainingMode | undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      fromTime: req.query.fromTime ? String(req.query.fromTime) : undefined,
      toTime: req.query.toTime ? String(req.query.toTime) : undefined,
      status: req.query.status as SlotStatus | undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    return sendSuccess(
      res,
      items,
      'Available slots fetched',
      200,
      buildPaginationMeta(page, limit, total),
    );
  },

  async listAdminConflicts(req: Request, res: Response) {
    const data = await availabilityService.detectAdminScheduleConflicts({
      trainerProfileId: req.query.trainerProfileId ? String(req.query.trainerProfileId) : undefined,
      skillId: req.query.skillId ? String(req.query.skillId) : undefined,
      trainingMode: req.query.trainingMode as TrainingMode | undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      fromTime: req.query.fromTime ? String(req.query.fromTime) : undefined,
      toTime: req.query.toTime ? String(req.query.toTime) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    return sendSuccess(res, data, 'Schedule conflicts scanned');
  },

  async listAdminBlockedDates(req: Request, res: Response) {
    const data = await availabilityService.listAdminBlockedDates({
      trainerProfileId: req.query.trainerProfileId ? String(req.query.trainerProfileId) : undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    return sendSuccess(res, data, 'Blocked dates fetched');
  },

  async setAdminRuleStatus(req: Request, res: Response) {
    const data = await availabilityService.setAdminRuleStatus(
      String(req.params.id),
      Boolean(req.body.isActive),
      req.body.notes,
      req.user!.id,
    );
    return sendSuccess(res, data, 'Availability rule status updated');
  },
};
