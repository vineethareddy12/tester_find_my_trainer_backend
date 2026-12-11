CREATE TABLE "booking_payment_receipts" (
  "id" UUID PRIMARY KEY,
  "booking_id" UUID NOT NULL REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DECIMAL(10,2) NOT NULL CHECK ("amount" > 0),
  "currency" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "recorded_by_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voided_at" TIMESTAMP(3),
  "voided_by_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "void_reason" TEXT
);
CREATE INDEX "booking_payment_receipts_booking_id_voided_at_idx"
  ON "booking_payment_receipts" ("booking_id", "voided_at");
