-- Extend contact_inquiries to capture structured public trainer booking inquiries & admin follow-up
ALTER TABLE "contact_inquiries"
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'CONTACT_PAGE',
  ADD COLUMN IF NOT EXISTS "trainer_profile_id" UUID,
  ADD COLUMN IF NOT EXISTS "trainer_name" TEXT,
  ADD COLUMN IF NOT EXISTS "skill_name" TEXT,
  ADD COLUMN IF NOT EXISTS "offering_title" TEXT,
  ADD COLUMN IF NOT EXISTS "preferred_mode" TEXT,
  ADD COLUMN IF NOT EXISTS "preferred_date" TEXT,
  ADD COLUMN IF NOT EXISTS "admin_notes" TEXT;

CREATE INDEX IF NOT EXISTS "contact_inquiries_source_created_at_idx" ON "contact_inquiries"("source", "created_at");
