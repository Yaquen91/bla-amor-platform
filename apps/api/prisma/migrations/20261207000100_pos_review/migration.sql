ALTER TABLE "PosSale" DROP CONSTRAINT "PosSale_status_check";
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_status_check" CHECK (
  "status" IN ('reserved', 'discrepancy', 'controlled', 'paid', 'collected', 'cancelled')
  OR ("status" = 'awaiting_transfer' AND "channel" = 'tiktok')
);
CREATE TABLE "PosSaleRevision" (
  "id" TEXT PRIMARY KEY, "saleId" INTEGER NOT NULL REFERENCES "PosSale"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "actorId" TEXT NOT NULL, "actorName" TEXT NOT NULL, "action" TEXT NOT NULL, "reason" TEXT NOT NULL,
  "changes" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PosSaleRevision_saleId_createdAt_idx" ON "PosSaleRevision" ("saleId", "createdAt");
