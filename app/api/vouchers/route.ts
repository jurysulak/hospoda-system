import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Seznam vydaných poukázek (nejnovější nahoře)
export async function GET() {
  const vouchers = await prisma.voucher.findMany({ orderBy: { id: "desc" }, take: 300 });
  return NextResponse.json(vouchers);
}

// Nová poukázka: částka v Kč a datum platnosti "YYYY-MM-DD"
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const amount = Number(body.amount);
  const ymd = typeof body.validUntil === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.validUntil) ? body.validUntil : null;
  if (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000) return NextResponse.json({ error: "Neplatná částka" }, { status: 400 });
  if (!ymd || isNaN(new Date(`${ymd}T12:00:00Z`).getTime())) return NextResponse.json({ error: "Neplatné datum platnosti" }, { status: 400 });
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 100) : null;
  const voucher = await prisma.voucher.create({ data: { amount, validUntil: new Date(`${ymd}T12:00:00Z`), note } });
  return NextResponse.json(voucher, { status: 201 });
}
