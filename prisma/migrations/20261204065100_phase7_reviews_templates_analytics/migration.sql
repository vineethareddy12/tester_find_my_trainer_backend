-- CreateEnum
CREATE TYPE "ReviewModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'HIDDEN');

-- AlterTable
ALTER TABLE "trainer_profiles" ADD COLUMN     "average_rating" DECIMAL(3,2),
ADD COLUMN     "review_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "trainer_reviews" ADD COLUMN     "booking_id" UUID,
ADD COLUMN     "is_reported" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "moderated_at" TIMESTAMP(3),
ADD COLUMN     "moderated_by_user_id" UUID,
ADD COLUMN     "moderation_notes" TEXT,
ADD COLUMN     "report_reason" TEXT,
ADD COLUMN     "status" "ReviewModerationStatus" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "notification_templates" (
    "id" UUID NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "channel" VARCHAR(40) NOT NULL DEFAULT 'EMAIL_AND_IN_APP',
    "subject_template" VARCHAR(255) NOT NULL,
    "body_template" TEXT NOT NULL,
    "placeholders_json" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_delivery_logs" (
    "id" UUID NOT NULL,
    "recipient_email" VARCHAR(180) NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "template_key" VARCHAR(80),
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notification_templates_key_key" ON "notification_templates"("key");

-- CreateIndex
CREATE INDEX "email_delivery_logs_status_created_at_idx" ON "email_delivery_logs"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "trainer_reviews_booking_id_key" ON "trainer_reviews"("booking_id");

-- CreateIndex
CREATE INDEX "trainer_reviews_status_is_reported_created_at_idx" ON "trainer_reviews"("status", "is_reported", "created_at");

-- AddForeignKey
ALTER TABLE "trainer_reviews" ADD CONSTRAINT "trainer_reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_reviews" ADD CONSTRAINT "trainer_reviews_moderated_by_user_id_fkey" FOREIGN KEY ("moderated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

