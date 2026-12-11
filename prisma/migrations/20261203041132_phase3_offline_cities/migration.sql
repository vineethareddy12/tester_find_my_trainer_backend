-- AlterTable
ALTER TABLE "trainer_mode_settings" ADD COLUMN     "offline_cities" TEXT[] DEFAULT ARRAY[]::TEXT[];
