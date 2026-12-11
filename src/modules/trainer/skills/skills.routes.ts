import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { trainerSkillsController } from './skills.controller';
import {
  addTrainerSkillSchema,
  trainerSkillIdSchema,
  updateTrainerSkillSchema,
} from './skills.validation';

export const trainerSkillsRouter = Router();

/**
 * @openapi
 * /trainer/skills:
 *   get:
 *     tags: ["8. Trainer Onboarding & Skills (TRAINER Only)"]
 *     summary: "[TRAINER Only] List trainer's own skills"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: Trainer skills list } }
 *   post:
 *     tags: ["8. Trainer Onboarding & Skills (TRAINER Only)"]
 *     summary: "[TRAINER Only] Add a skill to trainer profile (unlocked immediately after signup)"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 201: { description: Trainer skill added } }
 */
trainerSkillsRouter.get('/skills', authorizePermissions('trainer.skills.manage'), asyncHandler(trainerSkillsController.list));
trainerSkillsRouter.post('/skills', authorizePermissions('trainer.skills.manage'), validateRequest(addTrainerSkillSchema), asyncHandler(trainerSkillsController.create));

/**
 * @openapi
 * /trainer/skills/{id}:
 *   patch:
 *     tags: ["8. Trainer Onboarding & Skills (TRAINER Only)"]
 *     summary: "[TRAINER Only] Update trainer skill"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses: { 200: { description: Trainer skill updated } }
 *   delete:
 *     tags: ["8. Trainer Onboarding & Skills (TRAINER Only)"]
 *     summary: "[TRAINER Only] Remove trainer skill"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses: { 200: { description: Trainer skill removed } }
 */
trainerSkillsRouter.patch('/skills/:id', authorizePermissions('trainer.skills.manage'), validateRequest(updateTrainerSkillSchema), asyncHandler(trainerSkillsController.update));
trainerSkillsRouter.delete('/skills/:id', authorizePermissions('trainer.skills.manage'), validateRequest(trainerSkillIdSchema), asyncHandler(trainerSkillsController.remove));
