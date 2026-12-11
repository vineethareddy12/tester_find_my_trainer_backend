import { RoleCode } from '@prisma/client';
import { prisma } from '../../src/config/database';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
} from '../../src/modules/admin/roles-permissions/permissions.catalog';

export async function seedRolesAndPermissions(): Promise<void> {
  for (const perm of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
  }

  const rolesMetadata: Array<{ code: RoleCode; name: string; description: string }> = [
    {
      code: RoleCode.ADMIN,
      name: 'Administrator',
      description: 'Central platform administrator with full operational governance',
    },
    {
      code: RoleCode.TRAINER,
      name: 'Trainer',
      description: 'Verified subject-matter trainer managing skills, demos, availability, and assigned requests',
    },
    {
      code: RoleCode.APPLICANT,
      name: 'Applicant',
      description: 'Individual or corporate client discovering trainers and submitting booking requests',
    },
  ];

  for (const roleMeta of rolesMetadata) {
    const permissions = DEFAULT_ROLE_PERMISSIONS[roleMeta.code];
    await prisma.role.upsert({
      where: { code: roleMeta.code },
      update: {
        name: roleMeta.name,
        description: roleMeta.description,
        permissions,
      },
      create: {
        ...roleMeta,
        permissions,
      },
    });
  }
}
