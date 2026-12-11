ALTER TABLE "bookings"
  ALTER COLUMN "preferred_date" DROP NOT NULL,
  ALTER COLUMN "preferred_start_time" DROP NOT NULL,
  ALTER COLUMN "preferred_end_time" DROP NOT NULL,
  ADD COLUMN "coordination_mode" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "schedule_proposal" JSONB;
