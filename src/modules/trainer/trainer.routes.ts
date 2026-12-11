import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { trainerCertificationsRouter } from './certifications';
import { trainerDashboardRouter } from './dashboard';
import { trainerDemosRouter } from './demo-videos';
import { trainerExperienceRouter } from './experience';
import { trainerProfileRouter } from './profile';
import { trainerPhotoRouter } from './profile/photo.routes';
import { trainerSkillsRouter } from './skills';
import { trainerOfferingsRouter } from '../offerings';
import { trainerAvailabilityRouter } from '../availability';
import { trainerBookingsRouter } from '../bookings';
import { trainerCorporateRouter } from '../corporate';

export const trainerRouter = Router();

trainerRouter.use(authenticate);
trainerRouter.use('/', trainerBookingsRouter);
trainerRouter.use('/profile/photo', trainerPhotoRouter);
trainerRouter.use('/', trainerDashboardRouter);
trainerRouter.use('/', trainerProfileRouter);
trainerRouter.use('/', trainerExperienceRouter);
trainerRouter.use('/', trainerCertificationsRouter);
trainerRouter.use('/', trainerSkillsRouter);
trainerRouter.use('/', trainerDemosRouter);
trainerRouter.use('/', trainerOfferingsRouter);
trainerRouter.use('/', trainerAvailabilityRouter);
trainerRouter.use('/', trainerCorporateRouter);
