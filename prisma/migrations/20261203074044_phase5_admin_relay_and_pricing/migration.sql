-- CreateEnum
CREATE TYPE "BookingMessageChannel" AS ENUM ('APPLICANT_ADMIN', 'TRAINER_ADMIN');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'BOOKING_MESSAGE';

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "admin_quoted_currency" TEXT,
ADD COLUMN     "admin_quoted_fee" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "booking_messages" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "sender_user_id" UUID NOT NULL,
    "sender_role" "RoleCode" NOT NULL,
    "channel" "BookingMessageChannel" NOT NULL,
    "body" TEXT NOT NULL,
    "relayed_from_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "booking_messages_booking_id_channel_created_at_idx" ON "booking_messages"("booking_id", "channel", "created_at");

-- AddForeignKey
ALTER TABLE "booking_messages" ADD CONSTRAINT "booking_messages_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_messages" ADD CONSTRAINT "booking_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
