ALTER TABLE "PosSale" ADD COLUMN "deliveryStatus" TEXT CHECK (
  "deliveryStatus" IN ('ready_handover', 'hold', 'delivered', 'preparing', 'ready_pickup', 'ready_dispatch', 'picked_up', 'dispatched')
);
UPDATE "PosSale" SET "deliveryStatus" = CASE
  WHEN "status" = 'collected' THEN 'delivered'
  WHEN "channel" = 'pos' THEN 'ready_handover'
  ELSE 'preparing'
END WHERE "status" IN ('paid', 'collected');
ALTER TABLE "PosSaleRevision" ADD COLUMN "effectiveAt" TIMESTAMP(3);
