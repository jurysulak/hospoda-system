import { get } from "@vercel/blob";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Zobrazení účtenky/faktury ze soukromého úložiště
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const e = await prisma.expense.findUnique({ where: { id: Number((await params).id) }, select: { fileUrl: true, fileName: true, fileType: true } });
  if (!e?.fileUrl) return new Response("Soubor nenalezen", { status: 404 });
  const blob = await get(e.fileUrl, { access: "private" });
  if (!blob) return new Response("Soubor nenalezen", { status: 404 });
  return new Response(blob.stream, {
    headers: {
      "Content-Type": e.fileType || "application/octet-stream",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(e.fileName || "doklad")}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
