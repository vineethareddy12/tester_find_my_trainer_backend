import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { authRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validateRequest';
import { publicController } from './public.controller';
import {
  createContactInquirySchema,
  createTrainerBookingInquirySchema,
  listPublicDemosSchema,
  listPublicTrainersSchema,
  publicTrainerParamSchema,
} from './public.validation';

export const publicRouter = Router();

publicRouter.get(
  '/trainers',
  validateRequest(listPublicTrainersSchema),
  asyncHandler(publicController.listTrainers),
);

publicRouter.get(
  '/trainers/:id',
  validateRequest(publicTrainerParamSchema),
  asyncHandler(publicController.getTrainerDetail),
);

publicRouter.get(
  '/demos',
  validateRequest(listPublicDemosSchema),
  asyncHandler(publicController.listDemos),
);

publicRouter.get('/skills', asyncHandler(publicController.listSkills));

/**
 * @openapi
 * /public/contact:
 *   post:
 *     tags: ["7. Public Inquiries & Admin Follow-Up"]
 *     summary: "[Public] Submit general contact inquiry"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, phone, subject, message]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               phone: { type: string }
 *               subject: { type: string }
 *               message: { type: string }
 *     responses: { 201: { description: Inquiry received } }
 */
publicRouter.post(
  '/contact',
  authRateLimiter,
  validateRequest(createContactInquirySchema),
  asyncHandler(publicController.submitContact),
);

/**
 * @openapi
 * /public/trainer-inquiry:
 *   post:
 *     tags: ["7. Public Inquiries & Admin Follow-Up"]
 *     summary: "[Public] Submit immediate trainer booking lead inquiry"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, phone]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               phone: { type: string }
 *               trainerProfileId: { type: string, format: uuid }
 *               trainerName: { type: string }
 *               skillName: { type: string }
 *               offeringTitle: { type: string }
 *               preferredMode: { type: string }
 *               preferredDate: { type: string }
 *               message: { type: string }
 *     responses: { 201: { description: Trainer booking inquiry received } }
 */
publicRouter.post(
  '/trainer-inquiry',
  authRateLimiter,
  validateRequest(createTrainerBookingInquirySchema),
  asyncHandler(publicController.submitTrainerInquiry),
);
