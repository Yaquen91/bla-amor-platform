CREATE TABLE "FoundationCounter" (
  "id" TEXT PRIMARY KEY,
  "units" INTEGER NOT NULL CHECK ("units" >= 0)
);
CREATE TABLE "FoundationOperation" (
  "id" TEXT PRIMARY KEY,
  "counterId" TEXT NOT NULL,
  "units" INTEGER NOT NULL CHECK ("units" > 0)
);
