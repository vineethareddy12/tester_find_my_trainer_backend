-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('REQUESTED', 'UNDER_ADMIN_REVIEW', 'ASSIGNED_TO_TRAINER', 'ACCEPTED_BY_TRAINER', 'REJECTED_BY_TRAINER', 'ALTERNATIVE_TRAINER_ASSIGNED', 'RESCHEDULE_REQUESTED', 'PENDING_ADMIN_CONFIRMATION', 'CONFIRMED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "BookingAssignmentStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'SUPERSEDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('BOOKING_SUBMITTED', 'BOOKING_UNDER_REVIEW', 'BOOKING_ASSIGNED', 'TRAINER_ACCEPTED', 'TRAINER_REJECTED', 'ALTERNATIVE_TIMING_SUGGESTED', 'ALTERNATIVE_TRAINER_PROPOSED', 'BOOKING_CONFIRMED', 'RESCHEDULE_REQUESTED', 'RESCHEDULE_DECIDED', 'BOOKING_CANCELLED', 'BOOKING_COMPLETED', 'GENERAL');

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "booking_number" TEXT NOT NULL,
    "applicant_user_id" UUID NOT NULL,
    "requested_trainer_id" UUID NOT NULL,
    "assigned_trainer_id" UUID,
    "trainer_skill_id" UUID NOT NULL,
    "training_offering_id" UUID,
    "availability_slot_id" UUID,
    "batch_group_id" UUID,
    "training_mode" "TrainingMode" NOT NULL,
    "training_type" "TrainingType" NOT NULL,
    "learners_count" INTEGER NOT NULL DEFAULT 1,
    "preferred_date" DATE NOT NULL,
    "preferred_start_time" TEXT NOT NULL,
    "preferred_end_time" TEXT NOT NULL,
    "time_zone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "preferred_start_utc" TIMESTAMP(3),
    "preferred_end_utc" TIMESTAMP(3),
    "confirmed_date" DATE,
    "confirmed_start_time" TEXT,
    "confirmed_end_time" TEXT,
    "confirmed_start_utc" TIMESTAMP(3),
    "confirmed_end_utc" TIMESTAMP(3),
    "learning_goals" TEXT,
    "applicant_notes" TEXT,
    "admin_notes" TEXT,
    "meeting_link_or_venue" TEXT,
    "cancellation_reason" TEXT,
    "reschedule_requested_date" DATE,
    "reschedule_requested_start" TEXT,
    "reschedule_requested_end" TEXT,
    "reschedule_reason" TEXT,
    "requires_replacement_approval" BOOLEAN NOT NULL DEFAULT false,
    "replacement_approved_by_applicant" BOOLEAN,
    "prior_status_before_reschedule" "BookingStatus",
    "status" "BookingStatus" NOT NULL DEFAULT 'REQUESTED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_assignments" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "assigned_by_id" UUID NOT NULL,
    "is_alternative" BOOLEAN NOT NULL DEFAULT false,
    "status" "BookingAssignmentStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "booking_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_responses" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT,
    "suggested_dates_json" JSONB,
    "remarks_for_admin" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_confirmations" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "confirmed_by_id" UUID NOT NULL,
    "availability_slot_id" UUID,
    "batch_group_id" UUID,
    "confirmed_date" DATE NOT NULL,
    "confirmed_start_time" TEXT NOT NULL,
    "confirmed_end_time" TEXT NOT NULL,
    "time_zone" TEXT NOT NULL,
    "meeting_link_or_venue" TEXT,
    "final_fee" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "confirmed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_participants" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "applicant_user_id" UUID NOT NULL,
    "participant_name" TEXT NOT NULL,
    "participant_email" TEXT,
    "seats_reserved" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'RESERVED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_status_history" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "actor_role" "RoleCode" NOT NULL,
    "from_status" "BookingStatus",
    "to_status" "BookingStatus" NOT NULL,
    "reason" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL DEFAULT 'GENERAL',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_number_key" ON "bookings"("booking_number");

-- CreateIndex
CREATE INDEX "bookings_applicant_user_id_status_idx" ON "bookings"("applicant_user_id", "status");

-- CreateIndex
CREATE INDEX "bookings_assigned_trainer_id_status_idx" ON "bookings"("assigned_trainer_id", "status");

-- CreateIndex
CREATE INDEX "bookings_requested_trainer_id_status_idx" ON "bookings"("requested_trainer_id", "status");

-- CreateIndex
CREATE INDEX "bookings_status_created_at_idx" ON "bookings"("status", "created_at");

-- CreateIndex
CREATE INDEX "booking_assignments_booking_id_status_idx" ON "booking_assignments"("booking_id", "status");

-- CreateIndex
CREATE INDEX "booking_assignments_trainer_profile_id_status_idx" ON "booking_assignments"("trainer_profile_id", "status");

-- CreateIndex
CREATE INDEX "booking_responses_booking_id_created_at_idx" ON "booking_responses"("booking_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "booking_confirmations_booking_id_key" ON "booking_confirmations"("booking_id");

-- CreateIndex
CREATE INDEX "booking_participants_booking_id_idx" ON "booking_participants"("booking_id");

-- CreateIndex
CREATE INDEX "booking_status_history_booking_id_created_at_idx" ON "booking_status_history"("booking_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_requested_trainer_id_fkey" FOREIGN KEY ("requested_trainer_id") REFERENCES "trainer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_assigned_trainer_id_fkey" FOREIGN KEY ("assigned_trainer_id") REFERENCES "trainer_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_trainer_skill_id_fkey" FOREIGN KEY ("trainer_skill_id") REFERENCES "trainer_skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_training_offering_id_fkey" FOREIGN KEY ("training_offering_id") REFERENCES "training_offerings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_availability_slot_id_fkey" FOREIGN KEY ("availability_slot_id") REFERENCES "availability_slots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_batch_group_id_fkey" FOREIGN KEY ("batch_group_id") REFERENCES "batch_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_assignments" ADD CONSTRAINT "booking_assignments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_assignments" ADD CONSTRAINT "booking_assignments_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_assignments" ADD CONSTRAINT "booking_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_responses" ADD CONSTRAINT "booking_responses_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_responses" ADD CONSTRAINT "booking_responses_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_confirmations" ADD CONSTRAINT "booking_confirmations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_confirmations" ADD CONSTRAINT "booking_confirmations_confirmed_by_id_fkey" FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_confirmations" ADD CONSTRAINT "booking_confirmations_availability_slot_id_fkey" FOREIGN KEY ("availability_slot_id") REFERENCES "availability_slots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_confirmations" ADD CONSTRAINT "booking_confirmations_batch_group_id_fkey" FOREIGN KEY ("batch_group_id") REFERENCES "batch_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_participants" ADD CONSTRAINT "booking_participants_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_participants" ADD CONSTRAINT "booking_participants_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
