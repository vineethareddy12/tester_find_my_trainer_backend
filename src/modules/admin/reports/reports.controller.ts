import { Request, Response } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { sendSuccess } from '../../../common/responses';
import { reportsService } from './reports.service';
import { ReportCsvType } from './reports.types';

export const reportsController = {
  getSummary: asyncHandler(async (req: Request, res: Response) => {
    const months = Number(req.query.months) || 6;
    const data = await reportsService.getSummary(months);
    sendSuccess(res, data, 'Platform reports and analytics loaded');
  }),

  exportCsv: asyncHandler(async (req: Request, res: Response) => {
    const type = (req.query.type as ReportCsvType) || 'bookings';
    const { fileName, csv } = await reportsService.exportCsv(type);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(200).send(csv);
  }),
};
