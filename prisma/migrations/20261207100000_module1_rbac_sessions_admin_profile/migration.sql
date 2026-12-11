-- Safe production migration: Module 1 RBAC consolidation, ApplicantType STUDENT->INDIVIDUAL,
-- user custom/denied permissions, verification/reset token columns on users, and admin_profiles.

-- 1. Safely migrate ApplicantType enum (STUDENT -> INDIVIDUAL) without failing on existing rows
CREATE TYPE "ApplicantType_new" AS ENUM ('INDIVIDUAL', 'CORPORATE');
ALTER TABLE "public"."applicant_profiles" ALTER COLUMN "applicant_type" DROP DEFAULT;
ALTER TABLE "public"."applicant_profiles"
  ALTER COLUMN "applicant_type" TYPE "ApplicantType_new"
  USING (
    CASE
      WHEN "applicant_type"::text = 'STUDENT' THEN 'INDIVIDUAL'
      ELSE "applicant_type"::text
    END::"ApplicantType_new"
  );
ALTER TYPE "ApplicantType" RENAME TO "ApplicantType_old";
ALTER TYPE "ApplicantType_new" RENAME TO "ApplicantType";
DROP TYPE "public"."ApplicantType_old";
ALTER TABLE "applicant_profiles" ALTER COLUMN "applicant_type" SET DEFAULT 'INDIVIDUAL';

-- 2. Add new columns to roles and users before copying legacy join-table data
ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "custom_permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "denied_permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "reset_expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reset_token_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "role_code" "RoleCode" NOT NULL DEFAULT 'APPLICANT',
  ADD COLUMN IF NOT EXISTS "verification_expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "verification_token_hash" TEXT;

-- Backfill role_code & roles.permissions from legacy user_roles / role_permissions if present
UPDATE "users" u
SET "role_code" = sub.code
FROM (
  SELECT ur.user_id, r.code
  FROM "user_roles" ur
  JOIN "roles" r ON r.id = ur.role_id
) sub
WHERE u.id = sub.user_id;

UPDATE "roles" r
SET "permissions" = COALESCE(sub.perms, ARRAY[]::TEXT[])
FROM (
  SELECT rp.role_id, ARRAY_AGG(p.code) AS perms
  FROM "role_permissions" rp
  JOIN "permissions" p ON p.id = rp.permission_id
  GROUP BY rp.role_id
) sub
WHERE r.id = sub.role_id;

-- 3. Drop legacy token & join tables safely
ALTER TABLE "email_verification_tokens" DROP CONSTRAINT IF EXISTS "email_verification_tokens_user_id_fkey";
ALTER TABLE "password_reset_tokens" DROP CONSTRAINT IF EXISTS "password_reset_tokens_user_id_fkey";
ALTER TABLE "role_permissions" DROP CONSTRAINT IF EXISTS "role_permissions_permission_id_fkey";
ALTER TABLE "role_permissions" DROP CONSTRAINT IF EXISTS "role_permissions_role_id_fkey";
ALTER TABLE "user_roles" DROP CONSTRAINT IF EXISTS "user_roles_role_id_fkey";
ALTER TABLE "user_roles" DROP CONSTRAINT IF EXISTS "user_roles_user_id_fkey";

DROP TABLE IF EXISTS "email_verification_tokens";
DROP TABLE IF EXISTS "password_reset_tokens";
DROP TABLE IF EXISTS "role_permissions";
DROP TABLE IF EXISTS "user_roles";

-- 4. Create admin_profiles table
CREATE TABLE IF NOT EXISTS "admin_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "designation" TEXT NOT NULL DEFAULT 'Operations Administrator',
    "department" TEXT NOT NULL DEFAULT 'Platform Operations',
    "bio" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_profiles_pkey" PRIMARY KEY ("id")
);

-- 5. Create indexes & foreign keys
CREATE UNIQUE INDEX IF NOT EXISTS "admin_profiles_user_id_key" ON "admin_profiles"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "users_verification_token_hash_key" ON "users"("verification_token_hash");
CREATE UNIQUE INDEX IF NOT EXISTS "users_reset_token_hash_key" ON "users"("reset_token_hash");
CREATE INDEX IF NOT EXISTS "users_role_code_idx" ON "users"("role_code");

ALTER TABLE "users" ADD CONSTRAINT "users_role_code_fkey" FOREIGN KEY ("role_code") REFERENCES "roles"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admin_profiles" ADD CONSTRAINT "admin_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
