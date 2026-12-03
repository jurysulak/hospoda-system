import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cleanText } from "@/lib/menu";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const name = cleanText(body.name, 60);
  if (!name) return NextResponse.json({ error: "Chybí název sekce" }, { status: 400 });
  const last = await prisma.menuSection.aggregate({ _max: { order: true } });
  const section = await prisma.menuSection.create({
    data: { name, note: cleanText(body.note, 200), order: (last._max.order ?? -1) + 1 },
  });
  return NextResponse.json(section, { status: 201 });
}
