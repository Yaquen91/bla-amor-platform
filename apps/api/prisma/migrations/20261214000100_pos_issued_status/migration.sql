BEGIN;

ALTER TABLE "PosSale" DROP CONSTRAINT "PosSale_status_check";
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_status_check" CHECK (
  "status" IN ('reserved', 'discrepancy', 'controlled', 'paid', 'collected', 'cancelled')
  OR ("status" = 'awaiting_transfer' AND "channel" = 'tiktok')
  OR ("status" = 'issued' AND "channel" = 'pos')
);

COMMIT;
