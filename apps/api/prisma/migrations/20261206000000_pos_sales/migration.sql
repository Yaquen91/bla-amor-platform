ALTER TABLE "user" ADD COLUMN "posStation" INTEGER UNIQUE CHECK ("posStation" BETWEEN 1 AND 4);
UPDATE "user" SET "posStation" = 1 WHERE "email" = 'pos-demo@example.test' AND "role" = 'pos' AND "deletedAt" IS NULL;
ALTER TABLE "CatalogVariant" ADD COLUMN "posReserved" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "inventory_available_check" CHECK ("posReserved" >= 0 AND "reserve" + "posReserved" <= "counted");
CREATE TABLE "PosCustomer" ("id" TEXT PRIMARY KEY, "firstName" TEXT NOT NULL, "lastName" TEXT NOT NULL, "email" TEXT UNIQUE, "phone" TEXT UNIQUE);
CREATE TABLE "PosSale" (
  "id" SERIAL PRIMARY KEY, "requestId" TEXT NOT NULL UNIQUE, "actorId" TEXT NOT NULL, "station" INTEGER NOT NULL,
  "seller" TEXT NOT NULL, "customerId" TEXT REFERENCES "PosCustomer"("id") ON DELETE SET NULL,
  "customerName" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'reserved' CHECK ("status" IN ('reserved','controlled','paid','collected','cancelled')),
  "totalCents" INTEGER NOT NULL CHECK ("totalCents" > 0), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "controlledBy" TEXT, "collectedBy" TEXT
);
CREATE TABLE "PosLine" (
  "id" TEXT PRIMARY KEY, "saleId" INTEGER NOT NULL REFERENCES "PosSale"("id"), "variantId" TEXT NOT NULL REFERENCES "CatalogVariant"("id"),
  "sku" TEXT NOT NULL, "product" TEXT NOT NULL, "size" TEXT NOT NULL, "color" TEXT NOT NULL, "pattern" TEXT, "image" TEXT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0), "unitCents" INTEGER NOT NULL CHECK ("unitCents" > 0), UNIQUE ("saleId","variantId")
);
CREATE TABLE "PosPayment" (
  "id" TEXT PRIMARY KEY, "saleId" INTEGER NOT NULL REFERENCES "PosSale"("id"), "method" TEXT NOT NULL, "cents" INTEGER NOT NULL CHECK ("cents" > 0),
  "reference" TEXT, "actorId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "InventoryMovement" (
  "id" TEXT PRIMARY KEY, "variantId" TEXT NOT NULL REFERENCES "CatalogVariant"("id"), "saleId" INTEGER, "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL, "physicalDelta" INTEGER NOT NULL, "reservedDelta" INTEGER NOT NULL, "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "InventoryMovement_variantId_createdAt_idx" ON "InventoryMovement"("variantId","createdAt");
