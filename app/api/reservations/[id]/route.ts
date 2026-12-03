import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { applyTodayReservations, releaseTable, reservationData, STATUSES } from "@/lib/reservations";

export const dynamic = "force-dynamic";

// Úprava rezervace: údaje, stav (potvrdit/zrušit) a stůl
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const body = await req.json().catch(() => ({}));
  const old = await prisma.reservation.findUnique({ where: { id } });
  if (!old) return NextResponse.json({ error: "Rezervace nenalezena" }, { status: 404 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = {};
  if (body.name !== undefined) {
    const parsed = reservationData(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    Object.assign(data, parsed.data);
  }
  if (body.status !== undefined) {
    if (!(body.status in STATUSES)) return NextResponse.json({ error: "Neplatný stav" }, { status: 400 });
    data.status = body.status;
  }
  if (body.tableId !== undefined) data.tableId = Number(body.tableId) > 0 ? Number(body.tableId) : null;

  // Změna stolu, dne, času nebo zrušení → stará propiska na stole pryč a propíše se znovu
  const changed =
    (data.tableId !== undefined && data.tableId !== old.tableId) ||
    (data.date && data.date.getTime() !== old.date.getTime()) ||
    (data.time && data.time !== old.time) ||
    (data.name && data.name !== old.name) ||
    (data.status && data.status !== "CONFIRMED");
  if (changed) {
    await releaseTable(old);
    data.appliedAt = null;
  }
  await prisma.reservation.update({ where: { id }, data });
  await applyTodayReservations();
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const old = await prisma.reservation.delete({ where: { id: Number((await params).id) } }).catch(() => null);
  if (!old) return NextResponse.json({ error: "Rezervace nenalezena" }, { status: 404 });
  await releaseTable(old);
  return NextResponse.json({ ok: true });
}
