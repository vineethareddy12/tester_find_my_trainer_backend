ALTER TABLE "trainer_profiles" ADD COLUMN "profile_review_fields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
