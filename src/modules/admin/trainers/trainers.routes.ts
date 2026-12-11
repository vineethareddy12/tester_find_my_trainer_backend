import { Router } from 'express';
import { sendSuccess } from '../../../common/responses';
import { createTrainerDraft, sendTrainerInvite, trainerDraftSchema } from '../../auth/trainer-invite';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { adminTrainersController } from './trainers.controller';
import {
  accountDecisionSchema,
  completeInterviewSchema,
  listAdminTrainersSchema,
  markReadySchema,
  profileDecisionSchema,
  publishTrainerSchema,
  reviewDemoSchema,
  scheduleInterviewSchema,
  suspendTrainerSchema,
  trainerIdParamSchema,
} from './trainers.validation';

export const adminTrainersRouter = Router();

adminTrainersRouter.post('/trainers', authorizePermissions('admin.trainers.approve'),
  validateRequest(trainerDraftSchema), asyncHandler(async (req, res) =>
    sendSuccess(res, await createTrainerDraft(req.body, req.user!.id), 'Trainer draft saved', 201)));
adminTrainersRouter.post('/trainers/:id/send-invite', authorizePermissions('admin.trainers.approve'),
  validateRequest(trainerIdParamSchema), asyncHandler(async (req, res) =>
    sendSuccess(res, await sendTrainerInvite(String(req.params.id), req.user!.id), 'Trainer invite processed')));

adminTrainersRouter.get(
  '/interviews',
  authorizePermissions('admin.trainers.view'),
  asyncHandler(adminTrainersController.listInterviews),
);

/**
 * @openapi
 * /admin/trainers:
 *   get:
 *     tags: ["4. Admin - User Access & Approvals (ADMIN Only)"]
 *     summary: "[ADMIN Only] List trainer accounts & profiles for Admin review"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: accountStatus
 *         schema: { type: string, enum: [PENDING_APPROVAL, APPROVED, REJECTED, MORE_INFO_REQUIRED, SUSPENDED] }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200: { description: Paginated trainer records }
 */
adminTrainersRouter.get(
  '/trainers',
  authorizePermissions('admin.trainers.view'),
  validateRequest(listAdminTrainersSchema),
  asyncHandler(adminTrainersController.list),
);

/**
 * @openapi
 * /admin/trainers/{id}:
 *   get:
 *     tags: ["4. Admin - User Access & Approvals (ADMIN Only)"]
 *     summary: "[ADMIN Only] Inspect full TrainerProfile, documents, experience & checklist"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Detailed Trainer record for verification review }
 *       404: { description: Trainer profile not found }
 */
adminTrainersRouter.get(
  '/trainers/:id',
  authorizePermissions('admin.trainers.view'),
  validateRequest(trainerIdParamSchema),
  asyncHandler(adminTrainersController.getDetail),
);

/**
 * @openapi
 * /admin/trainers/{id}/account-decision:
 *   post:
 *     tags: ["4. Admin - User Access & Approvals (ADMIN Only)"]
 *     summary: "[ADMIN Only] Stage-1 Approve / Reject / Request Info for a Trainer account"
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: TrainerProfile UUID (from GET /admin/trainers)
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [decision]
 *             properties:
 *               decision: { type: string, enum: [APPROVE, REJECT, REQUEST_MORE_INFO] }
 *               notes: { type: string, example: "Identity and qualifications verified." }
 *     responses:
 *       200: { description: Trainer Stage-1 accountStatus updated and audited }
 *       404: { description: Trainer profile not found }
 */
adminTrainersRouter.post(
  '/trainers/:id/account-decision',
  authorizePermissions('admin.trainers.approve'),
  validateRequest(accountDecisionSchema),
  asyncHandler(adminTrainersController.decideAccount),
);

adminTrainersRouter.post(
  '/trainers/:id/profile-decision',
  authorizePermissions('admin.trainers.approve'),
  validateRequest(profileDecisionSchema),
  asyncHandler(adminTrainersController.decideProfile),
);

adminTrainersRouter.patch(
  '/trainers/:id/publish',
  authorizePermissions('admin.trainers.publish'),
  validateRequest(publishTrainerSchema),
  asyncHandler(adminTrainersController.setPublish),
);

adminTrainersRouter.patch(
  '/trainers/:id/status',
  authorizePermissions('admin.trainers.publish'),
  validateRequest(suspendTrainerSchema),
  asyncHandler(adminTrainersController.setSuspend),
);

adminTrainersRouter.patch(
  '/demos/:demoId/review',
  authorizePermissions('admin.trainers.approve'),
  validateRequest(reviewDemoSchema),
  asyncHandler(adminTrainersController.reviewDemo),
);

adminTrainersRouter.post(
  '/trainers/:id/interview/schedule',
  authorizePermissions('admin.trainers.approve'),
  validateRequest(scheduleInterviewSchema),
  asyncHandler(adminTrainersController.scheduleInterview),
);

adminTrainersRouter.post(
  '/trainers/:id/interview/complete',
  authorizePermissions('admin.trainers.approve'),
  validateRequest(completeInterviewSchema),
  asyncHandler(adminTrainersController.completeInterview),
);

adminTrainersRouter.post(
  '/trainers/:id/mark-ready',
  authorizePermissions('admin.trainers.approve'),
  validateRequest(markReadySchema),
  asyncHandler(adminTrainersController.markReady),
);

adminTrainersRouter.delete(
  '/trainers/:id',
  authorizePermissions('admin.trainers.publish'),
  validateRequest(trainerIdParamSchema),
  asyncHandler(adminTrainersController.deleteTrainer),
);
