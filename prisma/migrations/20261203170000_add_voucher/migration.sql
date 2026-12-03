-- Dárkové poukázky
CREATE TABLE IF NOT EXISTS "Voucher" (
    "id" SERIAL NOT NULL,
    "amount" INTEGER NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "redeemedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id")
);
