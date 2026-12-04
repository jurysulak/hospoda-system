import type { Prisma } from "@prisma/client";
import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendNewAndFlush } from "@/lib/eet/send";
import { createSaleEetRecord } from "@/lib/eet/record";
import { voucherNo, voucherTableId } from "@/lib/vouchers";

export const dynamic = "force-dynamic";

// Seznam vydaných poukázek (nejnovější nahoře)
export async function GET() {
  const vouchers = await prisma.voucher.findMany({ orderBy: { id: "desc" }, take: 300 });
  return NextResponse.json(vouchers);
}

// Nová poukázka: částka, platnost "YYYY-MM-DD" a jak byla zaplacena.
// Prodej za hotové/kartou je tržba (+ EET); při uplatnění se už do tržeb nepočítá.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const amount = Number(body.amount);
  const ymd = typeof body.validUntil === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.validUntil) ? body.validUntil : null;
  if (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000) return NextResponse.json({ error: "Neplatná částka" }, { status: 400 });
  if (!ymd || isNaN(new Date(`${ymd}T12:00:00Z`).getTime())) return NextResponse.json({ error: "Neplatné datum platnosti" }, { status: 400 });
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 100) : null;
  const saleMethod = body.saleMethod === "CASH" || body.saleMethod === "CARD" ? body.saleMethod : "FREE";

  const { voucher, eetId } = await prisma.$transaction(async (t) => {
    const tx = t as Prisma.TransactionClient;
    let voucher = await tx.voucher.create({ data: { amount, validUntil: new Date(`${ymd}T12:00:00Z`), note, saleMethod } });
    let eetId: number | null = null;
    if (saleMethod !== "FREE") {
      const order = await tx.order.create({
        data: {
          tableId: await voucherTableId(tx),
          status: "closed",
          closedAt: new Date(),
          items: { create: { productName: `Dárková poukázka č. ${voucherNo(voucher.id)}`, unitPrice: amount, quantity: 1, status: "SERVED" } },
        },
      });
      const payment = await tx.payment.create({ data: { orderId: order.id, amount, paymentMethod: saleMethod } });
      eetId = await createSaleEetRecord(tx, payment);
      voucher = await tx.voucher.update({ where: { id: voucher.id }, data: { salePaymentId: payment.id } });
    }
    return { voucher, eetId };
  });

  if (eetId !== null) after(() => sendNewAndFlush(eetId!));
  return NextResponse.json(voucher, { status: 201 });
}
