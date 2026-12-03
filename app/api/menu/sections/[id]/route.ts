import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cleanText, moveInList } from "@/lib/menu";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const body = await req.json().catch(() => ({}));
  if (body.move === "up" || body.move === "down") {
    const all = await prisma.menuSection.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }], select: { id: true } });
    await moveInList(all.map((s) => s.id), id, body.move, (sid, order) =>
      prisma.menuSection.update({ where: { id: sid }, data: { order } })
    );
    return NextResponse.json({ ok: true });
  }
  const name = cleanText(body.name, 60);
  if (!name) return NextResponse.json({ error: "Chybí název sekce" }, { status: 400 });
  const section = await prisma.menuSection.update({ where: { id }, data: { name, note: cleanText(body.note, 200) } });
  return NextResponse.json(section);
}

// Smaže sekci i s jejími položkami lístku (produkty v pokladně zůstanou)
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await prisma.menuSection.delete({ where: { id: Number((await params).id) } });
  return NextResponse.json({ ok: true });
}
