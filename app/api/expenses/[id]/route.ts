import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { expenseData } from "@/lib/expenses";

export const dynamic = "force-dynamic";

// Úprava výdaje. Když se nahraje nový soubor nebo se soubor odebere, starý se smaže z úložiště.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const body = await req.json().catch(() => ({}));
  const old = await prisma.expense.findUnique({ where: { id } });
  if (!old) return NextResponse.json({ error: "Výdaj nenalezen" }, { status: 404 });
  // keepFile = soubor se nemění
  const parsed = expenseData(body.keepFile ? { ...body, fileUrl: old.fileUrl, fileName: old.fileName, fileType: old.fileType } : body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  await prisma.expense.update({ where: { id }, data: parsed.data });
  if (old.fileUrl && old.fileUrl !== parsed.data.fileUrl) await del(old.fileUrl).catch(() => {});
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const old = await prisma.expense.delete({ where: { id } }).catch(() => null);
  if (!old) return NextResponse.json({ error: "Výdaj nenalezen" }, { status: 404 });
  if (old.fileUrl) await del(old.fileUrl).catch(() => {});
  return NextResponse.json({ ok: true });
}
