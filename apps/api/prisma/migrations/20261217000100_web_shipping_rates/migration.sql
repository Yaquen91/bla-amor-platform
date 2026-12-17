CREATE TABLE "WebShippingRates" (
  "id" INTEGER PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
  "insuranceMinimumCents" INTEGER NOT NULL CHECK ("insuranceMinimumCents" >= 0),
  "logisticsCents" INTEGER NOT NULL CHECK ("logisticsCents" >= 0)
);
INSERT INTO "WebShippingRates" VALUES (1, 10000000, 700000);
ALTER TABLE "WebOrder" ADD COLUMN "logisticsCents" INTEGER;
ALTER TABLE "WebOrder" ADD COLUMN "insuranceMinimumCents" INTEGER;
