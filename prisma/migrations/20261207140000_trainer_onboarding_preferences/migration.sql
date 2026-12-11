-- Add immediate trainer login onboarding preferences to trainer_profiles
ALTER TABLE "trainer_profiles"
  ADD COLUMN IF NOT EXISTS "expected_fee" DECIMAL(10, 2),
  ADD COLUMN IF NOT EXISTS "expected_currency" TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS "preferred_modes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "preferred_batches" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "available_from_month" TEXT,
  ADD COLUMN IF NOT EXISTS "available_to_month" TEXT,
  ADD COLUMN IF NOT EXISTS "onboarding_popup_done" BOOLEAN NOT NULL DEFAULT false;
