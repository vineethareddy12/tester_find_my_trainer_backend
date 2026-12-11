-- CreateEnum
CREATE TYPE "TrainingMode" AS ENUM ('ONLINE', 'OFFLINE');

-- CreateEnum
CREATE TYPE "TrainingType" AS ENUM ('ONE_TO_ONE', 'SMALL_BATCH', 'GROUP', 'CORPORATE');

-- CreateEnum
CREATE TYPE "DayOfWeek" AS ENUM ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN');

-- CreateEnum
CREATE TYPE "SlotStatus" AS ENUM ('AVAILABLE', 'FULL', 'BLOCKED');

-- CreateTable
CREATE TABLE "trainer_mode_settings" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "online_enabled" BOOLEAN NOT NULL DEFAULT true,
    "online_platforms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "online_timing_notes" TEXT,
    "primary_time_zone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "offline_enabled" BOOLEAN NOT NULL DEFAULT false,
    "offline_city" TEXT,
    "preferred_locations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "travel_available" BOOLEAN NOT NULL DEFAULT false,
    "max_travel_distance_km" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trainer_mode_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_offerings" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "trainer_skill_id" UUID NOT NULL,
    "training_mode" "TrainingMode" NOT NULL,
    "training_type" "TrainingType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "course_duration_value" INTEGER NOT NULL DEFAULT 4,
    "course_duration_unit" TEXT NOT NULL DEFAULT 'WEEKS',
    "total_sessions" INTEGER NOT NULL DEFAULT 1,
    "price" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "min_batch_size" INTEGER NOT NULL DEFAULT 1,
    "max_batch_size" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "compliance_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trainer_availability" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "trainer_skill_id" UUID NOT NULL,
    "training_offering_id" UUID,
    "training_mode" "TrainingMode" NOT NULL,
    "days_of_week" "DayOfWeek"[],
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "time_zone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "session_duration_minutes" INTEGER NOT NULL DEFAULT 60,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "effective_start_date" DATE NOT NULL,
    "effective_end_date" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trainer_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trainer_blocked_dates" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "all_day" BOOLEAN NOT NULL DEFAULT true,
    "start_time" TEXT,
    "end_time" TEXT,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trainer_blocked_dates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability_slots" (
    "id" UUID NOT NULL,
    "trainer_profile_id" UUID NOT NULL,
    "availability_rule_id" UUID NOT NULL,
    "trainer_skill_id" UUID NOT NULL,
    "training_offering_id" UUID,
    "training_mode" "TrainingMode" NOT NULL,
    "slot_date" DATE NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "start_utc" TIMESTAMP(3) NOT NULL,
    "end_utc" TIMESTAMP(3) NOT NULL,
    "time_zone" TEXT NOT NULL,
    "total_capacity" INTEGER NOT NULL DEFAULT 1,
    "booked_seats" INTEGER NOT NULL DEFAULT 0,
    "status" "SlotStatus" NOT NULL DEFAULT 'AVAILABLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "availability_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batch_groups" (
    "id" UUID NOT NULL,
    "training_offering_id" UUID NOT NULL,
    "availability_slot_id" UUID,
    "name" TEXT NOT NULL,
    "training_mode" "TrainingMode" NOT NULL,
    "training_type" "TrainingType" NOT NULL,
    "min_batch_size" INTEGER NOT NULL,
    "max_batch_size" INTEGER NOT NULL,
    "enrolled_count" INTEGER NOT NULL DEFAULT 0,
    "start_date" DATE,
    "end_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "batch_groups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trainer_mode_settings_trainer_profile_id_key" ON "trainer_mode_settings"("trainer_profile_id");

-- CreateIndex
CREATE INDEX "training_offerings_trainer_profile_id_is_active_idx" ON "training_offerings"("trainer_profile_id", "is_active");

-- CreateIndex
CREATE INDEX "training_offerings_trainer_skill_id_training_mode_training__idx" ON "training_offerings"("trainer_skill_id", "training_mode", "training_type");

-- CreateIndex
CREATE INDEX "trainer_availability_trainer_profile_id_is_active_idx" ON "trainer_availability"("trainer_profile_id", "is_active");

-- CreateIndex
CREATE INDEX "trainer_availability_trainer_skill_id_training_mode_idx" ON "trainer_availability"("trainer_skill_id", "training_mode");

-- CreateIndex
CREATE INDEX "trainer_blocked_dates_trainer_profile_id_start_date_end_dat_idx" ON "trainer_blocked_dates"("trainer_profile_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "availability_slots_trainer_profile_id_slot_date_status_idx" ON "availability_slots"("trainer_profile_id", "slot_date", "status");

-- CreateIndex
CREATE INDEX "availability_slots_availability_rule_id_slot_date_idx" ON "availability_slots"("availability_rule_id", "slot_date");

-- CreateIndex
CREATE INDEX "batch_groups_training_offering_id_status_idx" ON "batch_groups"("training_offering_id", "status");

-- AddForeignKey
ALTER TABLE "trainer_mode_settings" ADD CONSTRAINT "trainer_mode_settings_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_offerings" ADD CONSTRAINT "training_offerings_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_offerings" ADD CONSTRAINT "training_offerings_trainer_skill_id_fkey" FOREIGN KEY ("trainer_skill_id") REFERENCES "trainer_skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_availability" ADD CONSTRAINT "trainer_availability_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_availability" ADD CONSTRAINT "trainer_availability_trainer_skill_id_fkey" FOREIGN KEY ("trainer_skill_id") REFERENCES "trainer_skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_availability" ADD CONSTRAINT "trainer_availability_training_offering_id_fkey" FOREIGN KEY ("training_offering_id") REFERENCES "training_offerings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainer_blocked_dates" ADD CONSTRAINT "trainer_blocked_dates_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_trainer_profile_id_fkey" FOREIGN KEY ("trainer_profile_id") REFERENCES "trainer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_availability_rule_id_fkey" FOREIGN KEY ("availability_rule_id") REFERENCES "trainer_availability"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_trainer_skill_id_fkey" FOREIGN KEY ("trainer_skill_id") REFERENCES "trainer_skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_training_offering_id_fkey" FOREIGN KEY ("training_offering_id") REFERENCES "training_offerings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_groups" ADD CONSTRAINT "batch_groups_training_offering_id_fkey" FOREIGN KEY ("training_offering_id") REFERENCES "training_offerings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_groups" ADD CONSTRAINT "batch_groups_availability_slot_id_fkey" FOREIGN KEY ("availability_slot_id") REFERENCES "availability_slots"("id") ON DELETE SET NULL ON UPDATE CASCADE;
