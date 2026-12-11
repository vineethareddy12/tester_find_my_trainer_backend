-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ProficiencyLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT');

-- DropIndex
DROP INDEX "trainer_profiles_account_status_is_published_idx";

-- AlterTable
ALTER TABLE "trainer_profiles" ADD COLUMN     "account_review_notes" TEXT,
ADD COLUMN     "bio" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "headline" TEXT,
ADD COLUMN     "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "photo_url" TEXT,
ADD COLUMN     "profile_approval_status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "profile_completion_pct" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "profile_review_notes" TEXT,
ADD COLUMN     "published_at" TIMESTAMP(3),
ADD COLUMN     "state" TEXT,
ADD COLUMN     "total_experience_years" DECIMAL(4,1) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "skill_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skills" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trainer_skills" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "proficiency_level" "ProficiencyLevel" NOT NULL,
    "years_experience" DECIMAL(4,1) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trainer_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill_demo_videos" (
    "id" UUID NOT NULL,
    "trainer_skill_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "video_url" TEXT NOT NULL,
    "storage_key" TEXT,
    "duration_seconds" INTEGER,
    "review_status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "review_notes" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_demo_videos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trainer_experience" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "organization" TEXT NOT NULL,
    "role_title" TEXT NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trainer_experience_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trainer_certifications" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "issuing_body" TEXT NOT NULL,
    "issue_date" TIMESTAMP(3),
    "expiry_date" TIMESTAMP(3),
    "credential_id" TEXT,
    "certificate_file_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trainer_certifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trainer_documents" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "document_type" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_key" TEXT,
    "review_status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trainer_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "skill_categories_name_key" ON "skill_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "skill_categories_slug_key" ON "skill_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "skills_name_key" ON "skills"("name");

-- CreateIndex
CREATE UNIQUE INDEX "skills_slug_key" ON "skills"("slug");

-- CreateIndex
CREATE INDEX "skills_category_id_idx" ON "skills"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "trainer_skills_trainer_profile_id_skill_id_key" ON "trainer_skills"("trainer_profile_id", "skill_id");

-- CreateIndex
CREATE INDEX "skill_demo_videos_trainer_skill_id_review_status_idx" ON "skill_demo_videos"("trainer_skill_id", "review_status");

-- CreateIndex
CREATE INDEX "trainer_experience_trainer_profile_id_idx" ON "trainer_experience"("trainer_profile_id");

-- CreateIndex
CREATE INDEX "trainer_certifications_trainer_profile_id_idx" ON "trainer_certifications"("trainer_profile_id");

-- CreateIndex
CREATE INDEX "trainer_documents_trainer_profile_id_idx" ON "trainer_documents"("trainer_profile_id");

-- CreateIndex
CREATE INDEX "trainer_profiles_account_status_profile_approval_status_is__idx" ON "trainer_profiles"("account_status", "profile_approval_status", "is_published");

-- CreateIndex
CREATE INDEX "trainer_profiles_city_country_idx" ON "trainer_profiles"("city", "country");

-- AddForeignKey
ALTER TABLE "skills" ADD CONSTRAINT "skills_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "skill_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_skills" ADD CONSTRAINT "trainer_skills_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_skills" ADD CONSTRAINT "trainer_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_demo_videos" ADD CONSTRAINT "skill_demo_videos_trainer_skill_id_fkey" FOREIGN KEY ("trainer_skill_id") REFERENCES "trainer_skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_experience" ADD CONSTRAINT "trainer_experience_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_certifications" ADD CONSTRAINT "trainer_certifications_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_documents" ADD CONSTRAINT "trainer_documents_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
