import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { itemData } from "@/lib/menu";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const sectionId = Number(body.sectionId);
  const data = itemData(body);
  if (!sectionId || !data) return NextResponse.json({ error: "Chybí sekce nebo název" }, { status: 400 });
  const last = await prisma.menuItem.aggregate({ where: { sectionId }, _max: { order: true } });
  const item = await prisma.menuItem.create({ data: { ...data, sectionId, order: (last._max.order ?? -1) + 1 } });
  return NextResponse.json(item, { status: 201 });
}
