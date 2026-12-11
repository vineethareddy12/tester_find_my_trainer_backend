ALTER TABLE "trainer_profiles" ADD COLUMN "experience_provided" BOOLEAN NOT NULL DEFAULT false;
UPDATE "trainer_profiles" SET "experience_provided" = true WHERE "total_experience_years" > 0;
