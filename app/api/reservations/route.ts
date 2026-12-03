import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { applyTodayReservations, reservationData } from "@/lib/reservations";

export const dynamic = "force-dynamic";

// Rezervace za měsíc + všechny nepotvrzené (nové) bez ohledu na měsíc
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const now = new Date();
  const year = Number(sp.get("year")) || now.getFullYear();
  const month = Number(sp.get("month")) || now.getMonth() + 1;
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 1));
  const include = { table: { select: { id: true, name: true, section: true } } };
  const [reservations, pending] = await Promise.all([
    prisma.reservation.findMany({ where: { date: { gte: from, lt: to } }, orderBy: [{ date: "asc" }, { time: "asc" }], include }),
    prisma.reservation.findMany({ where: { status: "NEW" }, orderBy: [{ date: "asc" }, { time: "asc" }], include }),
  ]);
  return NextResponse.json({ year, month, reservations, pending });
}

// Rezervace zapsaná obsluhou (např. po telefonu) – rovnou potvrzená
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const parsed = reservationData(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const tableId = Number(body.tableId) > 0 ? Number(body.tableId) : null;
  const r = await prisma.reservation.create({ data: { ...parsed.data, source: "POS", status: "CONFIRMED", tableId } });
  await applyTodayReservations();
  return NextResponse.json({ id: r.id }, { status: 201 });
}
