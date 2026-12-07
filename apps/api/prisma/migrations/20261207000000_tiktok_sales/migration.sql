ALTER TABLE "PosSale" ADD COLUMN "channel" TEXT NOT NULL DEFAULT 'pos'
  CHECK ("channel" IN ('pos', 'tiktok'));
ALTER TABLE "PosSale" DROP CONSTRAINT "PosSale_status_check";
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_status_check" CHECK (
  "status" IN ('reserved', 'controlled', 'paid', 'collected', 'cancelled')
  OR ("status" = 'awaiting_transfer' AND "channel" = 'tiktok')
);
