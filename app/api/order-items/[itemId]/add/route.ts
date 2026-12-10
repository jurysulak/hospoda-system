import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await params;
    const numericId = Number(itemId);

    if (isNaN(numericId)) {
      return NextResponse.json(
        { error: "Neplatné ID položky" },
        { status: 400 }
      );
    }

    // Kuchyň už položku vydala → další kus musí být nová položka, jinak by ho kuchyň neviděla
    const item = await prisma.orderItem.findUnique({ where: { id: numericId } });
    if (item?.status === "DONE") {
      const { orderId, productId, productName, unitPrice, note, payerName } = item;
      const same = { orderId, productId, productName, unitPrice, note, payerName, status: "SERVED" };
      const waiting = await prisma.orderItem.findFirst({ where: same });
      const added = waiting
        ? await prisma.orderItem.update({ where: { id: waiting.id }, data: { quantity: { increment: 1 } } })
        : await prisma.orderItem.create({ data: { ...same, quantity: 1 } });
      return NextResponse.json(added);
    }

    const updated = await prisma.orderItem.update({
      where: { id: numericId },
      data: {
        quantity: { increment: 1 },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Chyba při přičtení položky:", error);
    return NextResponse.json(
      { error: "Chyba při přičtení položky" },
      { status: 500 }
    );
  }
}