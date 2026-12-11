import { BadRequestError, ConflictError, NotFoundError } from '../../../common/errors';
import { SkillCategoryDto, SkillDto } from './skills.dto';
import { skillsRepository } from './skills.repository';

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const skillsService = {
  async listCategories(onlyActive = false): Promise<SkillCategoryDto[]> {
    const rows = await skillsRepository.findCategories(onlyActive);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      isActive: r.isActive,
      skillsCount: r._count.skills,
    }));
  },

  async createCategory(
    payload: { name: string; description?: string },
    adminUserId: string,
  ): Promise<SkillCategoryDto> {
    const slug = toSlug(payload.name);
    const existing = await skillsRepository.findCategoryBySlug(slug);
    if (existing) throw new ConflictError('A category with this name already exists');

    const created = await skillsRepository.createCategory(
      { name: payload.name, slug, description: payload.description },
      adminUserId,
    );
    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      description: created.description,
      isActive: created.isActive,
    };
  },

  async updateCategory(
    id: string,
    payload: { name?: string; description?: string | null; isActive?: boolean },
    adminUserId: string,
  ): Promise<SkillCategoryDto> {
    const existing = await skillsRepository.findCategoryById(id);
    if (!existing) throw new NotFoundError('Skill category not found');

    const slug = payload.name ? toSlug(payload.name) : undefined;
    const updated = await skillsRepository.updateCategory(id, { ...payload, slug }, adminUserId);
    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
      isActive: updated.isActive,
    };
  },

  async deleteCategory(id: string, adminUserId: string) {
    const existing = await skillsRepository.findCategoryById(id);
    if (!existing) throw new NotFoundError('Skill category not found');

    const skillsCount = await skillsRepository.countSkillsByCategory(id);
    if (skillsCount > 0) {
      throw new ConflictError(
        'Cannot delete category while skills exist under it. Remove the skills first or deactivate the category.',
      );
    }

    await skillsRepository.deleteCategory(id, adminUserId);
    return { deleted: true };
  },

  async listSkills(onlyActive = false): Promise<SkillDto[]> {
    const rows = await skillsRepository.findSkills(onlyActive);
    return rows.map((r) => ({
      id: r.id,
      categoryId: r.categoryId,
      categoryName: r.category.name,
      categoryIsActive: r.category.isActive,
      name: r.name,
      slug: r.slug,
      isActive: r.isActive,
    }));
  },

  async createSkill(
    payload: { categoryId: string; name: string },
    adminUserId: string,
  ): Promise<SkillDto> {
    const category = await skillsRepository.findCategoryById(payload.categoryId);
    if (!category) throw new NotFoundError('Selected skill category not found');
    if (!category.isActive) {
      throw new BadRequestError('Cannot add a skill under an inactive category');
    }

    const slug = toSlug(payload.name);
    const existing = await skillsRepository.findSkillBySlug(slug);
    if (existing) throw new ConflictError('This technology/skill already exists');

    const created = await skillsRepository.createSkill(
      { categoryId: payload.categoryId, name: payload.name, slug },
      adminUserId,
    );
    return {
      id: created.id,
      categoryId: created.categoryId,
      categoryName: created.category.name,
      categoryIsActive: created.category.isActive,
      name: created.name,
      slug: created.slug,
      isActive: created.isActive,
    };
  },

  async updateSkill(
    id: string,
    payload: { categoryId?: string; name?: string; isActive?: boolean },
    adminUserId: string,
  ): Promise<SkillDto> {
    const existing = await skillsRepository.findSkillById(id);
    if (!existing) throw new NotFoundError('Skill not found');

    const targetCategoryId = payload.categoryId ?? existing.categoryId;
    const targetCategory = await skillsRepository.findCategoryById(targetCategoryId);
    if (!targetCategory) throw new NotFoundError('Target skill category not found');

    if (payload.isActive === true && !targetCategory.isActive) {
      throw new BadRequestError(
        'Cannot activate this skill while its category is inactive. Activate the category first.',
      );
    }

    const slug = payload.name ? toSlug(payload.name) : undefined;
    const updated = await skillsRepository.updateSkill(id, { ...payload, slug }, adminUserId);
    return {
      id: updated.id,
      categoryId: updated.categoryId,
      categoryName: updated.category.name,
      categoryIsActive: updated.category.isActive,
      name: updated.name,
      slug: updated.slug,
      isActive: updated.isActive,
    };
  },

  async deleteOrDeactivateSkill(id: string, adminUserId: string) {
    const existing = await skillsRepository.findSkillById(id);
    if (!existing) throw new NotFoundError('Skill not found');

    const usageCount = await skillsRepository.countTrainerSkillUsage(id);
    if (usageCount > 0) {
      await skillsRepository.updateSkill(id, { isActive: false }, adminUserId);
      return { action: 'deactivated' as const };
    }
    await skillsRepository.deleteSkill(id, adminUserId);
    return { action: 'deleted' as const };
  },
};
