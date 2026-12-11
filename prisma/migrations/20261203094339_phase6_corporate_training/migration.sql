-- CreateEnum
CREATE TYPE "CorporateDeliveryMode" AS ENUM ('ONLINE', 'ONSITE', 'HYBRID');

-- CreateEnum
CREATE TYPE "CorporateRequestStatus" AS ENUM ('SUBMITTED', 'SHORTLISTING', 'QUOTED', 'PROPOSAL_ACCEPTED', 'PROPOSAL_DECLINED', 'BOOKING_CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CorporateShortlistStatus" AS ENUM ('SHORTLISTED', 'INQUIRY_SENT', 'TRAINER_AVAILABLE', 'TRAINER_DECLINED', 'SELECTED');

-- CreateEnum
CREATE TYPE "CorporateQuotationStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'CORPORATE_REQUEST_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'CORPORATE_INQUIRY_FORWARDED';
ALTER TYPE "NotificationType" ADD VALUE 'CORPORATE_QUOTATION_SENT';
ALTER TYPE "NotificationType" ADD VALUE 'CORPORATE_QUOTATION_DECIDED';
ALTER TYPE "NotificationType" ADD VALUE 'CORPORATE_BOOKING_CONFIRMED';

-- CreateTable
CREATE TABLE "corporate_clients" (
    "id" UUID NOT NULL,
    "applicant_user_id" UUID NOT NULL,
    "company_name" VARCHAR(180) NOT NULL,
    "contact_person_name" VARCHAR(120) NOT NULL,
    "contact_email" VARCHAR(180) NOT NULL,
    "contact_phone" VARCHAR(32) NOT NULL,
    "billing_address" TEXT,
    "gst_or_tax_id" VARCHAR(60),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "corporate_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corporate_training_requests" (
    "id" UUID NOT NULL,
    "reference_code" VARCHAR(24) NOT NULL,
    "corporate_client_id" UUID NOT NULL,
    "applicant_user_id" UUID NOT NULL,
    "technology_scope" VARCHAR(255) NOT NULL,
    "training_objectives" TEXT,
    "participant_count" INTEGER NOT NULL,
    "delivery_mode" "CorporateDeliveryMode" NOT NULL,
    "preferred_start_date" DATE NOT NULL,
    "preferred_end_date" DATE,
    "preferred_start_time" VARCHAR(16) NOT NULL DEFAULT '09:00',
    "preferred_end_time" VARCHAR(16) NOT NULL DEFAULT '17:00',
    "applicant_timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    "duration_hours" INTEGER,
    "duration_days" INTEGER,
    "location_city" VARCHAR(120),
    "location_venue" VARCHAR(200),
    "status" "CorporateRequestStatus" NOT NULL DEFAULT 'SUBMITTED',
    "admin_notes" TEXT,
    "selected_trainer_profile_id" UUID,
    "booking_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "corporate_training_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corporate_trainer_shortlists" (
    "id" UUID NOT NULL,
    "corporate_request_id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "status" "CorporateShortlistStatus" NOT NULL DEFAULT 'INQUIRY_SENT',
    "inquiry_notes" TEXT,
    "trainer_response_note" TEXT,
    "trainer_proposed_fee" INTEGER,
    "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "corporate_trainer_shortlists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corporate_quotations" (
    "id" UUID NOT NULL,
    "quotation_number" VARCHAR(24) NOT NULL,
    "corporate_request_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "title" VARCHAR(180) NOT NULL,
    "line_items" JSONB NOT NULL,
    "subtotal_amount" INTEGER NOT NULL,
    "tax_amount" INTEGER NOT NULL DEFAULT 0,
    "total_amount" INTEGER NOT NULL,
    "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
    "valid_until" DATE NOT NULL,
    "terms_and_conditions" TEXT,
    "status" "CorporateQuotationStatus" NOT NULL DEFAULT 'SENT',
    "created_by_user_id" UUID NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),
    "decision_remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "corporate_quotations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "corporate_clients_applicant_user_id_idx" ON "corporate_clients"("applicant_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "corporate_clients_applicant_user_id_company_name_key" ON "corporate_clients"("applicant_user_id", "company_name");

-- CreateIndex
CREATE UNIQUE INDEX "corporate_training_requests_reference_code_key" ON "corporate_training_requests"("reference_code");

-- CreateIndex
CREATE UNIQUE INDEX "corporate_training_requests_booking_id_key" ON "corporate_training_requests"("booking_id");

-- CreateIndex
CREATE INDEX "corporate_training_requests_status_created_at_idx" ON "corporate_training_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "corporate_training_requests_applicant_user_id_created_at_idx" ON "corporate_training_requests"("applicant_user_id", "created_at");

-- CreateIndex
CREATE INDEX "corporate_trainer_shortlists_trainer_profile_id_status_idx" ON "corporate_trainer_shortlists"("trainer_profile_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "corporate_trainer_shortlists_corporate_request_id_trainer_p_key" ON "corporate_trainer_shortlists"("corporate_request_id", "trainer_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "corporate_quotations_quotation_number_key" ON "corporate_quotations"("quotation_number");

-- CreateIndex
CREATE INDEX "corporate_quotations_status_sent_at_idx" ON "corporate_quotations"("status", "sent_at");

-- CreateIndex
CREATE UNIQUE INDEX "corporate_quotations_corporate_request_id_version_key" ON "corporate_quotations"("corporate_request_id", "version");

-- AddForeignKey
ALTER TABLE "corporate_clients" ADD CONSTRAINT "corporate_clients_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_training_requests" ADD CONSTRAINT "corporate_training_requests_corporate_client_id_fkey" FOREIGN KEY ("corporate_client_id") REFERENCES "corporate_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_training_requests" ADD CONSTRAINT "corporate_training_requests_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_training_requests" ADD CONSTRAINT "corporate_training_requests_selected_trainer_profile_id_fkey" FOREIGN KEY ("selected_trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_training_requests" ADD CONSTRAINT "corporate_training_requests_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_trainer_shortlists" ADD CONSTRAINT "corporate_trainer_shortlists_corporate_request_id_fkey" FOREIGN KEY ("corporate_request_id") REFERENCES "corporate_training_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_trainer_shortlists" ADD CONSTRAINT "corporate_trainer_shortlists_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_quotations" ADD CONSTRAINT "corporate_quotations_corporate_request_id_fkey" FOREIGN KEY ("corporate_request_id") REFERENCES "corporate_training_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corporate_quotations" ADD CONSTRAINT "corporate_quotations_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
