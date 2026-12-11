import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { applicantDashboardRouter } from './dashboard';
import { applicantMeProfileRouter } from './profile';

export const applicantRouter = Router();

applicantRouter.use(authenticate);
applicantRouter.use('/', applicantDashboardRouter);
applicantRouter.use('/', applicantMeProfileRouter);

