ALTER TABLE "PosSale" ADD COLUMN "issuerEmail" TEXT;

UPDATE "PosSale" AS sale
SET "issuerEmail" = account."email"
FROM "user" AS account
WHERE sale."actorId" = account."id";
