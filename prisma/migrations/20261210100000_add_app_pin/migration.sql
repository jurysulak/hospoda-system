-- Jednotný PIN (storno, souhrn, výdaje)
CREATE TABLE IF NOT EXISTS "AppPin" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "hash" TEXT,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    CONSTRAINT "AppPin_pkey" PRIMARY KEY ("id")
);
