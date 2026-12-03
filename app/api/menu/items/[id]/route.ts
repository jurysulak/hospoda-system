import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { itemData, moveInList } from "@/lib/menu";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const body = await req.json().catch(() => ({}));
  if (body.move === "up" || body.move === "down") {
    const item = await prisma.menuItem.findUnique({ where: { id }, select: { sectionId: true } });
    if (!item) return NextResponse.json({ error: "Položka nenalezena" }, { status: 404 });
    const all = await prisma.menuItem.findMany({
      where: { sectionId: item.sectionId },
      orderBy: [{ order: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    await moveInList(all.map((i) => i.id), id, body.move, (iid, order) =>
      prisma.menuItem.update({ where: { id: iid }, data: { order } })
    );
    return NextResponse.json({ ok: true });
  }
  if (typeof body.isVisible === "boolean" && body.name === undefined) {
    return NextResponse.json(await prisma.menuItem.update({ where: { id }, data: { isVisible: body.isVisible } }));
  }
  const data = itemData(body);
  if (!data) return NextResponse.json({ error: "Chybí název" }, { status: 400 });
  return NextResponse.json(await prisma.menuItem.update({ where: { id }, data }));
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await prisma.menuItem.delete({ where: { id: Number((await params).id) } });
  return NextResponse.json({ ok: true });
}
