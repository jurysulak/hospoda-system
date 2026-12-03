-- Výdaje (účtenky a faktury)
CREATE TABLE IF NOT EXISTS "Expense" (
    "id" SERIAL NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "supplier" TEXT,
    "note" TEXT,
    "paymentMethod" TEXT NOT NULL DEFAULT 'CASH',
    "docType" TEXT,
    "fileUrl" TEXT,
    "fileName" TEXT,
    "fileType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Expense_date_idx" ON "Expense"("date");
