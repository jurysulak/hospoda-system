import type { Prisma } from "@prisma/client";

export const VOUCHER_TABLE = "Poukázky";
export const voucherNo = (id: number) => String(id).padStart(4, "0");

// Skrytý stůl pro prodeje poukázek (smazaný = nezobrazuje se na mapě, platby zůstávají v tržbách)
export async function voucherTableId(tx: Prisma.TransactionClient): Promise<number> {
  const t = await tx.table.findFirst({ where: { name: VOUCHER_TABLE } });
  if (t) return t.id;
  const created = await tx.table.create({ data: { name: VOUCHER_TABLE, section: "Vnitřek", status: "open", deletedAt: new Date() } });
  return created.id;
}
