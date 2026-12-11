import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../../common/responses';
import { adminTrainersService } from './trainers.service';

export const adminTrainersController = {
  async list(req: Request, res: Response) {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 10);
    const { items, total } = await adminTrainersService.listTrainers({
      page,
      limit,
      search: req.query.search as string | undefined,
      accountStatus: req.query.accountStatus as never,
      profileApprovalStatus: req.query.profileApprovalStatus as never,
      isPublished: req.query.isPublished as unknown as boolean | undefined,
    });
    return sendSuccess(res, items, 'Trainers fetched', 200, buildPaginationMeta(page, limit, total));
  },

  async listInterviews(req: Request, res: Response) {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const { items, total } = await adminTrainersService.listInterviews({
      page,
      limit,
      status: req.query.status ? String(req.query.status) : undefined,
      result: req.query.result ? String(req.query.result) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    return sendSuccess(res, items, 'Interviews fetched', 200, buildPaginationMeta(page, limit, total));
  },

  async getDetail(req: Request, res: Response) {
    const data = await adminTrainersService.getTrainerDetail(String(req.params.id));
    return sendSuccess(res, data, 'Trainer detail fetched');
  },

  async decideAccount(req: Request, res: Response) {
    const data = await adminTrainersService.decideAccount(
      String(req.params.id),
      req.body.decision,
      req.body.notes,
      req.user!.id,
    );
    return sendSuccess(res, data, 'Trainer account decision recorded');
  },

  async decideProfile(req: Request, res: Response) {
    const data = await adminTrainersService.decideProfile(
      String(req.params.id),
      req.body.decision,
      req.body.notes,
      req.user!.id,
      req.body.fields,
    );
    return sendSuccess(res, data, 'Trainer profile decision recorded');
  },

  async setPublish(req: Request, res: Response) {
    const data = await adminTrainersService.setPublishState(
      String(req.params.id),
      req.body.isPublished,
      req.user!.id,
    );
    return sendSuccess(
      res,
      data,
      req.body.isPublished ? 'Trainer published publicly' : 'Trainer unpublished',
    );
  },

  async setSuspend(req: Request, res: Response) {
    const data = await adminTrainersService.setSuspendState(
      String(req.params.id),
      req.body.suspend,
      req.body.notes,
      req.user!.id,
    );
    return sendSuccess(res, data, req.body.suspend ? 'Trainer suspended' : 'Trainer reactivated');
  },

  async reviewDemo(req: Request, res: Response) {
    const data = await adminTrainersService.reviewDemoVideo(
      String(req.params.demoId),
      req.body.decision,
      req.body.notes,
      req.user!.id,
      req.body.versionId,
    );
    return sendSuccess(res, data, 'Demo video review saved');
  },

  async scheduleInterview(req: Request, res: Response) {
    const data = await adminTrainersService.scheduleInterview(
      String(req.params.id),
      req.body.interviewerName,
      req.body.interviewScheduledAt,
      req.body.interviewNotes,
      req.user!.id,
    );
    return sendSuccess(res, data, 'Interview scheduled');
  },

  async completeInterview(req: Request, res: Response) {
    const data = await adminTrainersService.completeInterview(
      String(req.params.id),
      req.body.result,
      req.body.interviewNotes,
      req.user!.id,
    );
    return sendSuccess(res, data, 'Interview result recorded');
  },

  async markReady(req: Request, res: Response) {
    const data = await adminTrainersService.markReadyForPublish(
      String(req.params.id),
      req.body.notes,
      req.user!.id,
    );
    return sendSuccess(res, data, 'Trainer marked ready (100%)');
  },

  async deleteTrainer(req: Request, res: Response) {
    const data = await adminTrainersService.deleteTrainer(String(req.params.id), req.user!.id);
    return sendSuccess(res, data, 'Trainer deleted permanently');
  },
};
