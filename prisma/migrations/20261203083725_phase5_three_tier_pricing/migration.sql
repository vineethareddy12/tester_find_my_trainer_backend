-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "trainer_payout_currency" TEXT,
ADD COLUMN     "trainer_payout_fee" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "training_offerings" ADD COLUMN     "admin_display_price" DECIMAL(10,2);
