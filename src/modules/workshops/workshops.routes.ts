import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { workshopsService } from './workshops.service';

export const publicWorkshopsRouter = Router();

publicWorkshopsRouter.get('/', async (req, res, next) => {
  try {
    const data = await workshopsService.listPublic({
      search: req.query.search as string | undefined,
      category: req.query.category as string | undefined,
      mode: req.query.mode as string | undefined,
      upcomingOnly: req.query.upcomingOnly === 'true',
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

publicWorkshopsRouter.get('/:slug', async (req, res, next) => {
  try {
    const data = await workshopsService.getPublicBySlug(req.params.slug);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

publicWorkshopsRouter.post('/:id/inquire', async (req, res, next) => {
  try {
    const data = await workshopsService.submitInquiry(req.params.id, req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export const adminWorkshopsRouter = Router();
adminWorkshopsRouter.use(authenticate);

adminWorkshopsRouter.get('/', async (_req, res, next) => {
  try {
    const data = await workshopsService.listAdmin();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminWorkshopsRouter.post('/', async (req, res, next) => {
  try {
    const data = await workshopsService.create(req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminWorkshopsRouter.patch('/:id', async (req, res, next) => {
  try {
    const data = await workshopsService.update(req.params.id, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminWorkshopsRouter.delete('/:id', async (req, res, next) => {
  try {
    const data = await workshopsService.remove(req.params.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminWorkshopsRouter.get('/inquiries/list', async (req, res, next) => {
  try {
    const data = await workshopsService.listInquiries({
      status: req.query.status as string | undefined,
      workshopId: req.query.workshopId as string | undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminWorkshopsRouter.patch('/inquiries/:id', async (req, res, next) => {
  try {
    const data = await workshopsService.updateInquiry(req.params.id, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
