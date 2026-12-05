
CREATE TABLE "CatalogAttribute" ("id" TEXT PRIMARY KEY, "kind" TEXT NOT NULL, "name" TEXT NOT NULL, "image" TEXT, "position" INTEGER NOT NULL DEFAULT 0, UNIQUE ("kind", "name"));
CREATE TABLE "CatalogProduct" ("id" TEXT PRIMARY KEY, "code" TEXT NOT NULL UNIQUE, "name" TEXT NOT NULL, "category" TEXT NOT NULL, "description" TEXT NOT NULL, "priceCents" INTEGER NOT NULL CHECK ("priceCents" > 0), "promotionalCents" INTEGER, "web" BOOLEAN NOT NULL DEFAULT false, "pos" BOOLEAN NOT NULL DEFAULT false, "popular" BOOLEAN NOT NULL DEFAULT false, "restocked" BOOLEAN NOT NULL DEFAULT false);
CREATE TABLE "CatalogVariant" ("id" TEXT PRIMARY KEY, "sku" TEXT NOT NULL UNIQUE, "productId" TEXT NOT NULL REFERENCES "CatalogProduct" ("id") ON DELETE CASCADE, "combination" TEXT NOT NULL, "sizeId" TEXT NOT NULL, "colorId" TEXT NOT NULL, "patternId" TEXT, "counted" INTEGER NOT NULL CHECK ("counted" >= 0), "reserve" INTEGER NOT NULL CHECK ("reserve" BETWEEN 0 AND "counted"), "priceCents" INTEGER, UNIQUE ("productId", "combination"));
CREATE TABLE "StockPolicy" ("id" INTEGER PRIMARY KEY CHECK ("id" = 1), "enabled" BOOLEAN NOT NULL, "percentage" INTEGER NOT NULL CHECK ("percentage" BETWEEN 0 AND 100));

