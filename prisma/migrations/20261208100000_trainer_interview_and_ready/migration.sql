-- Add interview tracking and ready-to-publish flags to trainer_profiles
ALTER TABLE "trainer_profiles"
  ADD COLUMN IF NOT EXISTS "interview_status" TEXT NOT NULL DEFAULT 'NOT_SCHEDULED',
  ADD COLUMN IF NOT EXISTS "interviewer_name" TEXT,
  ADD COLUMN IF NOT EXISTS "interview_scheduled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "interview_completed_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "interview_result" TEXT,
  ADD COLUMN IF NOT EXISTS "interview_notes" TEXT,
  ADD COLUMN IF NOT EXISTS "is_ready_for_publish" BOOLEAN NOT NULL DEFAULT false;
