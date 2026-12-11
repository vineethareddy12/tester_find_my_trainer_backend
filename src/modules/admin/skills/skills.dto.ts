export interface SkillCategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  skillsCount?: number;
}

export interface SkillDto {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryIsActive: boolean;
  name: string;
  slug: string;
  isActive: boolean;
}
