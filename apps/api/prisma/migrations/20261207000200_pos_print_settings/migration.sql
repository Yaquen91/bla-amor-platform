CREATE TABLE "PosPrintSettings" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "includeMatrix" BOOLEAN NOT NULL DEFAULT TRUE
);
