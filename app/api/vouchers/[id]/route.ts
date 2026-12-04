import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { eetEnabled, sendNewAndFlush } from "@/lib/eet/send";
import { pragueToday } from "@/lib/reservations";

export const dynamic = "force-dynamic";

// Ověření poukázky při placení stolu
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await prisma.voucher.findUnique({ where: { id: Number((await params).id) } });
  if (!v) return NextResponse.json({ error: "Poukázka s tímto číslem neexistuje" }, { status: 404 });
  if (v.redeemedAt) return NextResponse.json({ error: `Poukázka už byla uplatněna ${v.redeemedAt.toLocaleDateString("cs-CZ")}` }, { status: 409 });
  if (v.validUntil.toISOString().slice(0, 10) < pragueToday()) return NextResponse.json({ error: "Poukázce vypršela platnost" }, { status: 409 });
  return NextResponse.json({ id: v.id, amount: v.amount, validUntil: v.validUntil });
}

// Ruční uplatnění poukázky mimo platbu stolu (redeemed: true) nebo vrácení ručního uplatnění (false)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const body = await req.json().catch(() => ({}));
  if (typeof body.redeemed !== "boolean") return NextResponse.json({ error: "Chybí stav" }, { status: 400 });
  const v = await prisma.voucher.findUnique({ where: { id } });
  if (!v) return NextResponse.json({ error: "Poukázka nenalezena" }, { status: 404 });
  if (!body.redeemed && v.redeemedPaymentId) {
    return NextResponse.json({ error: "Poukázka byla uplatněna při placení stolu – vrátí se stornem té platby v Historii plateb." }, { status: 409 });
  }
  const updated = await prisma.voucher.update({ where: { id }, data: { redeemedAt: body.redeemed ? new Date() : null } });
  return NextResponse.json(updated);
}

// Smazání (zrušení) poukázky. Prodaná poukázka se stornuje i v tržbách a EET.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const v = await prisma.voucher.findUnique({ where: { id } });
  if (!v) return NextResponse.json({ error: "Poukázka nenalezena" }, { status: 404 });
  if (v.redeemedAt) return NextResponse.json({ error: "Uplatněnou poukázku nejde zrušit" }, { status: 409 });

  const eetId = await prisma.$transaction(async (tx) => {
    let eetId: number | null = null;
    if (v.salePaymentId) {
      const cancelledAt = new Date();
      const p = await tx.payment.findUnique({ where: { id: v.salePaymentId } });
      if (p && !p.cancelledAt) {
        await tx.payment.update({ where: { id: p.id }, data: { cancelledAt } });
        await tx.order.update({ where: { id: p.orderId }, data: { status: "cancelled" } });
        if (eetEnabled()) {
          const rec = await tx.eetRecord.create({ data: { paymentId: p.id, kind: "STORNO", amount: -p.amount, datTrzby: cancelledAt } });
          eetId = rec.id;
        }
      }
    }
    await tx.voucher.delete({ where: { id } });
    return eetId;
  });

  if (eetId !== null) after(() => sendNewAndFlush(eetId!));
  return NextResponse.json({ ok: true });
}
