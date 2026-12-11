import bcrypt from 'bcrypt';
import { RoleCode, UserStatus } from '@prisma/client';
import { prisma } from '../../src/config/database';

export async function seedInitialAdmin(): Promise<void> {
  const adminEmail = process.env.ADMIN_SEED_EMAIL;
  const adminPassword = process.env.ADMIN_SEED_PASSWORD;
  const adminName = process.env.ADMIN_SEED_NAME || 'Platform Administrator';
  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'Missing ADMIN_SEED_EMAIL or ADMIN_SEED_PASSWORD in environment variables. Seed aborted to avoid hardcoded credentials.',
    );
  }

  await prisma.role.findUniqueOrThrow({ where: { code: RoleCode.ADMIN } });
  const passwordHash = await bcrypt.hash(adminPassword, saltRounds);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail.toLowerCase() },
    update: { fullName: adminName, passwordHash, status: UserStatus.ACTIVE, roleCode: RoleCode.ADMIN },
    create: {
      email: adminEmail.toLowerCase(),
      passwordHash,
      fullName: adminName,
      roleCode: RoleCode.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.adminProfile.upsert({
    where: { userId: adminUser.id },
    update: {},
    create: {
      userId: adminUser.id,
      designation: 'Platform Operations Administrator',
      department: 'Central Governance',
    },
  });
}
