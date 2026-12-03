import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Uplatnění poukázky (redeemed: true) nebo vrácení omylem uplatněné (false)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const body = await req.json().catch(() => ({}));
  if (typeof body.redeemed !== "boolean") return NextResponse.json({ error: "Chybí stav" }, { status: 400 });
  const v = await prisma.voucher.update({ where: { id }, data: { redeemedAt: body.redeemed ? new Date() : null } }).catch(() => null);
  if (!v) return NextResponse.json({ error: "Poukázka nenalezena" }, { status: 404 });
  return NextResponse.json(v);
}

// Smazání omylem vytvořené poukázky
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await prisma.voucher.delete({ where: { id: Number((await params).id) } }).catch(() => null);
  if (!v) return NextResponse.json({ error: "Poukázka nenalezena" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
