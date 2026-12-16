import { guestBookingRouter } from '../modules/bookings/booking-drafts';
import { Router } from 'express';
import { env } from '../config/env';
import { managedMediaRouter } from '../integrations/media/routes';
import { trainerDocumentUploadRouter } from '../modules/trainer/document-uploads/document-uploads.routes';
import { documentFilesRouter } from '../modules/trainer/document-uploads/document-files.routes';
import { demoAccessRouter } from '../modules/trainer/demo-videos/demo-videos.access';
import { adminRouter } from '../modules/admin/admin.routes';
import { publicSkillsRouter } from '../modules/admin/skills';
import { applicantRouter } from '../modules/applicant/applicant.routes';
import { applicantMeProfileRouter } from '../modules/applicant/profile';
import { authRouter } from '../modules/auth/auth.routes';
import { applicantBookingsRouter } from '../modules/bookings';
import { corporateApplicantRouter } from '../modules/corporate';
import { notificationsRouter } from '../modules/notifications';
import { publicRouter } from '../modules/public';
import { adminWorkshopsRouter, publicWorkshopsRouter } from '../modules/workshops/workshops.routes';
import { reviewsRouter } from '../modules/reviews';
import { trainerRouter } from '../modules/trainer/trainer.routes';
import { uploadsRouter } from '../modules/uploads';
import { usersRouter } from '../modules/users/users.routes';

export const apiV1Router = Router();

apiV1Router.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Find My Trainer API is healthy',
    data: { status: 'ok', timestamp: new Date().toISOString() },
  });
});

apiV1Router.use('/auth', authRouter);
apiV1Router.use('/users', usersRouter);
apiV1Router.use(demoAccessRouter);
apiV1Router.use('/media', managedMediaRouter);
apiV1Router.use('/trainer/document-uploads', trainerDocumentUploadRouter);
apiV1Router.use('/document-files', documentFilesRouter);
apiV1Router.use('/public/workshops', publicWorkshopsRouter);
apiV1Router.use('/public', publicRouter);
apiV1Router.use('/skills', publicSkillsRouter);
// Compatibility for explicitly opted-in old clients. Managed uploads are the default.
if (env.LEGACY_UPLOADS_ENABLED) apiV1Router.use('/uploads', uploadsRouter);
apiV1Router.use('/admin/workshops', adminWorkshopsRouter);
apiV1Router.use('/admin', adminRouter);
apiV1Router.use('/guest-bookings', guestBookingRouter);
apiV1Router.use('/trainer', trainerRouter);
apiV1Router.use('/trainers/me', trainerRouter);
apiV1Router.use('/applicant', applicantRouter);
apiV1Router.use('/applicants', applicantMeProfileRouter);
apiV1Router.use('/bookings', applicantBookingsRouter);
apiV1Router.use('/corporate', corporateApplicantRouter);
apiV1Router.use('/reviews', reviewsRouter);
apiV1Router.use('/notifications', notificationsRouter);
