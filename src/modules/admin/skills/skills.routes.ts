import { Router } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler';
import { authorizePermissions } from '../../../middleware/authorize';
import { validateRequest } from '../../../middleware/validateRequest';
import { SKILLS_CONSTANTS } from './skills.constants';
import { skillsController } from './skills.controller';
import {
  createCategorySchema,
  createSkillSchema,
  idParamSchema,
  updateCategorySchema,
  updateSkillSchema,
} from './skills.validation';

export const publicSkillsRouter = Router();

/**
 * @openapi
 * /skills/categories:
 *   get:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[Public] List active skill categories"
 *     responses:
 *       200: { description: Active skill categories }
 */
publicSkillsRouter.get('/categories', asyncHandler(skillsController.listPublicCategories));

/**
 * @openapi
 * /skills:
 *   get:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[Public] List active skills"
 *     responses:
 *       200: { description: Active skills list }
 */
publicSkillsRouter.get('/', asyncHandler(skillsController.listPublicSkills));

export const adminSkillsRouter = Router();
adminSkillsRouter.use('/skills', authorizePermissions(SKILLS_CONSTANTS.PERMISSION_MANAGE));

/**
 * @openapi
 * /admin/skills/categories:
 *   get:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] List all skill categories"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: All categories } }
 *   post:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] Create a skill category"
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *               description: { type: string }
 *     responses: { 201: { description: Category created } }
 */
adminSkillsRouter.get('/skills/categories', asyncHandler(skillsController.listAdminCategories));
adminSkillsRouter.post('/skills/categories', validateRequest(createCategorySchema), asyncHandler(skillsController.createCategory));

/**
 * @openapi
 * /admin/skills/categories/{id}:
 *   patch:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] Update a skill category"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses: { 200: { description: Category updated } }
 *   delete:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] Delete a skill category"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses: { 200: { description: Category deleted } }
 */
adminSkillsRouter.patch('/skills/categories/:id', validateRequest(updateCategorySchema), asyncHandler(skillsController.updateCategory));
adminSkillsRouter.delete('/skills/categories/:id', validateRequest(idParamSchema), asyncHandler(skillsController.deleteCategory));

/**
 * @openapi
 * /admin/skills:
 *   get:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] List all skills"
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: All skills } }
 *   post:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] Create a skill"
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [categoryId, name]
 *             properties:
 *               categoryId: { type: string, format: uuid }
 *               name: { type: string }
 *               description: { type: string }
 *     responses: { 201: { description: Skill created } }
 */
adminSkillsRouter.get('/skills', asyncHandler(skillsController.listAdminSkills));
adminSkillsRouter.post('/skills', validateRequest(createSkillSchema), asyncHandler(skillsController.createSkill));

/**
 * @openapi
 * /admin/skills/{id}:
 *   patch:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] Update a skill"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses: { 200: { description: Skill updated } }
 *   delete:
 *     tags: ["6. Skills & Categories (Public & ADMIN)"]
 *     summary: "[ADMIN Only] Delete a skill"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses: { 200: { description: Skill deleted } }
 */
adminSkillsRouter.patch('/skills/:id', validateRequest(updateSkillSchema), asyncHandler(skillsController.updateSkill));
adminSkillsRouter.delete('/skills/:id', validateRequest(idParamSchema), asyncHandler(skillsController.deleteSkill));
