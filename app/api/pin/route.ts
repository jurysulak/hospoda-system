import { NextResponse } from "next/server";
import { changePin, checkPin, type PinResult } from "@/lib/pin";

export const dynamic = "force-dynamic";

const reply = (r: PinResult) =>
  r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status });

// Ověření PINu
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return reply(await checkPin(body?.code));
}

// Změna PINu – jen se znalostí současného
export async function PUT(req: Request) {
  const body = await req.json().catch(() => ({}));
  return reply(await changePin(body?.code, body?.newPin));
}
