ALTER TABLE "CatalogAttribute"
  ADD COLUMN "hex" TEXT,
  ADD CONSTRAINT "CatalogAttribute_hex_check"
    CHECK ("hex" IS NULL OR ("kind" = 'color' AND "hex" ~ '^#[0-9A-F]{6}$'));
