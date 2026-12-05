CREATE TABLE "CatalogCategory" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "parentId" TEXT REFERENCES "CatalogCategory"("id") ON DELETE SET NULL
);
ALTER TABLE "CatalogProduct"
  ADD COLUMN "classificationId" TEXT REFERENCES "CatalogCategory"("id") ON DELETE SET NULL,
  ADD COLUMN "gallery" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "hasHistory" BOOLEAN NOT NULL DEFAULT false;
