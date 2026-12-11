ALTER TABLE "contact_inquiries"
  ADD COLUMN "training_type" TEXT,
  ADD COLUMN "learners_count" INTEGER,
  ADD COLUMN "booking_draft" JSONB;

ALTER TABLE "bookings"
  ADD COLUMN "source_inquiry_id" UUID,
  ADD COLUMN "guest_booking" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "guest_approval_token_hash" TEXT,
  ADD COLUMN "guest_approval_proposal_id" TEXT,
  ADD COLUMN "guest_approval_expires_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "bookings_source_inquiry_id_key" ON "bookings"("source_inquiry_id");
CREATE UNIQUE INDEX "bookings_guest_approval_token_hash_key" ON "bookings"("guest_approval_token_hash");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_source_inquiry_id_fkey"
  FOREIGN KEY ("source_inquiry_id") REFERENCES "contact_inquiries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
