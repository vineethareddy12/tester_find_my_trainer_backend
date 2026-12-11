-- AlterTable
ALTER TABLE "trainer_profiles" ADD COLUMN     "photo_upload_id" UUID;

-- AlterTable
ALTER TABLE "skill_demo_videos" ADD COLUMN     "active_version_id" UUID,
ADD COLUMN     "pending_version_id" UUID;

-- AlterTable
ALTER TABLE "trainer_certifications" ADD COLUMN     "file_id" UUID;

-- AlterTable
ALTER TABLE "trainer_documents" ADD COLUMN     "file_id" UUID,
ALTER COLUMN "file_url" DROP NOT NULL;

-- CreateTable
CREATE TABLE "managed_media" (
    "sequence" BIGSERIAL NOT NULL,
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "staging_key" TEXT NOT NULL,
    "storage_key" TEXT,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "actual_mime_type" TEXT,
    "actual_size_bytes" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'UPLOAD_AUTHORIZED',
    "target_id" UUID,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "managed_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_video_versions" (
    "id" UUID NOT NULL,
    "demo_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UPLOADING',
    "review_status" TEXT NOT NULL DEFAULT 'PENDING',
    "manifest_key" TEXT,
    "thumbnail_key" TEXT,
    "duration_seconds" INTEGER,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claimed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "demo_video_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "managed_media_sequence_key" ON "managed_media"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "managed_media_staging_key_key" ON "managed_media"("staging_key");

-- CreateIndex
CREATE UNIQUE INDEX "managed_media_storage_key_key" ON "managed_media"("storage_key");

-- CreateIndex
CREATE INDEX "managed_media_owner_id_purpose_idx" ON "managed_media"("owner_id", "purpose");

-- CreateIndex
CREATE INDEX "managed_media_status_expires_at_idx" ON "managed_media"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "demo_video_versions_media_id_key" ON "demo_video_versions"("media_id");

-- CreateIndex
CREATE INDEX "demo_video_versions_status_created_at_idx" ON "demo_video_versions"("status", "created_at");

-- CreateIndex
CREATE INDEX "demo_video_versions_demo_id_idx" ON "demo_video_versions"("demo_id");

-- CreateIndex
CREATE UNIQUE INDEX "trainer_profiles_photo_upload_id_key" ON "trainer_profiles"("photo_upload_id");

-- CreateIndex
CREATE UNIQUE INDEX "trainer_certifications_file_id_key" ON "trainer_certifications"("file_id");

-- CreateIndex
CREATE UNIQUE INDEX "trainer_documents_file_id_key" ON "trainer_documents"("file_id");

-- AddForeignKey
ALTER TABLE "trainer_profiles" ADD CONSTRAINT "trainer_profiles_photo_upload_id_fkey" FOREIGN KEY ("photo_upload_id") REFERENCES "managed_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_certifications" ADD CONSTRAINT "trainer_certifications_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "managed_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_documents" ADD CONSTRAINT "trainer_documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "managed_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_media" ADD CONSTRAINT "managed_media_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_video_versions" ADD CONSTRAINT "demo_video_versions_demo_id_fkey" FOREIGN KEY ("demo_id") REFERENCES "skill_demo_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_video_versions" ADD CONSTRAINT "demo_video_versions_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "managed_media"("id") ON DELETE CASCADE ON UPDATE CASCADE;

