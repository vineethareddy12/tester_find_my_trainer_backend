import 'dotenv/config';
import { prisma } from '../src/config/database';
import { seedInitialAdmin } from './seeds/admin.seed';
import { seedRolesAndPermissions } from './seeds/rolesPermissions.seed';
import { seedPlatformSettings } from './seeds/settings.seed';
import { seedSkillsCatalog } from './seeds/skills.seed';

async function main() {
  console.log('Running Find My Trainer database seed...');
  await seedRolesAndPermissions();
  await seedInitialAdmin();
  await seedPlatformSettings();
  await seedSkillsCatalog();
  console.log('Database seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
