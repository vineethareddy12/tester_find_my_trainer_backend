import { prisma } from '../../src/config/database';

const CATEGORIES_AND_SKILLS: Array<{
  name: string;
  slug: string;
  description: string;
  skills: Array<{ name: string; slug: string }>;
}> = [
  {
    name: 'Backend & Systems',
    slug: 'backend-systems',
    description: 'Enterprise backend engineering, APIs, and distributed architectures',
    skills: [
      { name: 'Java', slug: 'java' },
      { name: 'Spring Boot', slug: 'spring-boot' },
      { name: 'Node.js', slug: 'nodejs' },
      { name: 'Python', slug: 'python' },
    ],
  },
  {
    name: 'Frontend & UI',
    slug: 'frontend-ui',
    description: 'Modern web interfaces, TypeScript, and component design systems',
    skills: [
      { name: 'React.js', slug: 'reactjs' },
      { name: 'TypeScript', slug: 'typescript' },
      { name: 'Angular', slug: 'angular' },
      { name: 'Next.js', slug: 'nextjs' },
    ],
  },
  {
    name: 'Cloud & DevOps',
    slug: 'cloud-devops',
    description: 'Cloud infrastructure, containers, CI/CD, and reliability engineering',
    skills: [
      { name: 'AWS', slug: 'aws' },
      { name: 'Docker', slug: 'docker' },
      { name: 'Kubernetes', slug: 'kubernetes' },
      { name: 'Terraform', slug: 'terraform' },
    ],
  },
  {
    name: 'Data & Databases',
    slug: 'data-databases',
    description: 'Relational databases, analytics, and data engineering',
    skills: [
      { name: 'PostgreSQL', slug: 'postgresql' },
      { name: 'MySQL', slug: 'mysql' },
      { name: 'Data Engineering', slug: 'data-engineering' },
      { name: 'Machine Learning', slug: 'machine-learning' },
    ],
  },
];

export async function seedSkillsCatalog(): Promise<void> {
  for (const cat of CATEGORIES_AND_SKILLS) {
    const category = await prisma.skillCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description },
      create: {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
      },
    });

    for (const skill of cat.skills) {
      await prisma.skill.upsert({
        where: { slug: skill.slug },
        update: { name: skill.name, categoryId: category.id },
        create: {
          name: skill.name,
          slug: skill.slug,
          categoryId: category.id,
        },
      });
    }
  }
}
