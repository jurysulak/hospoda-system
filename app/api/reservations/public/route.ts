import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { dayRange, pragueToday, reservationData } from "@/lib/reservations";

export const dynamic = "force-dynamic";

// Žádost o rezervaci z webu hospody → v pokladně jako "Nová" (čeká na potvrzení obsluhou)
const ALLOWED = ["https://hospodausulaku.cz", "https://www.hospodausulaku.cz", "https://hospody-u-sulaku.vercel.app"];
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  Vary: "Origin",
});

export async function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cors(req.headers.get("origin")) });
}

export async function POST(req: Request) {
  const headers = cors(req.headers.get("origin"));
  const body = await req.json().catch(() => ({}));
  // Past na roboty (skryté pole na webu) – tváříme se, že je vše v pořádku
  if (body.web) return NextResponse.json({ ok: true }, { headers });

  const parsed = reservationData(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400, headers });
  const today = pragueToday();
  const maxDay = new Date(Date.now() + 366 * 864e5).toISOString().slice(0, 10);
  if (parsed.ymd < today || parsed.ymd > maxDay) return NextResponse.json({ error: "Neplatné datum" }, { status: 400, headers });

  // Ochrana proti zahlcení: max 3 žádosti z jednoho telefonu za den a 30 z webu za hodinu
  const [samePhone, lastHour] = await Promise.all([
    prisma.reservation.count({ where: { source: "WEB", phone: parsed.data.phone, createdAt: dayRange(today) } }),
    prisma.reservation.count({ where: { source: "WEB", createdAt: { gte: new Date(Date.now() - 3600e3) } } }),
  ]);
  if (samePhone >= 3 || lastHour >= 30) return NextResponse.json({ error: "Příliš mnoho žádostí" }, { status: 429, headers });

  await prisma.reservation.create({ data: { ...parsed.data, source: "WEB", status: "NEW" } });
  return NextResponse.json({ ok: true }, { status: 201, headers });
}
