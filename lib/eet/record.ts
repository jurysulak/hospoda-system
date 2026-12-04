import type { Prisma } from "@prisma/client";
import { eetEnabled } from "@/lib/eet/send";

// Záznam evidované tržby vzniká ve stejné transakci jako platba – nic se neztratí ani při výpadku.
// Eviduje se jen to, co host skutečně zaplatil (hotově/kartou) – část uhrazená poukázkou ne,
// ta se evidovala při prodeji poukázky.
export async function createSaleEetRecord(
  tx: Prisma.TransactionClient,
  payment: { id: number; amount: number; voucherAmount?: number; createdAt: Date }
): Promise<number | null> {
  if (!eetEnabled()) return null;
  const amount = payment.amount - (payment.voucherAmount ?? 0);
  if (amount <= 0) return null;
  const rec = await tx.eetRecord.create({
    data: { paymentId: payment.id, kind: "SALE", amount, datTrzby: payment.createdAt },
  });
  return rec.id;
}
