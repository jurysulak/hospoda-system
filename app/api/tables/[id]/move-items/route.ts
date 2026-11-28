// app/api/tables/[id]/move-items/route.ts
// Přesun vybraných kusů položek: jinému hostovi u stejného stolu, nebo na jiný stůl.
// Body: { items: [{ itemId, quantity }], targetTableId?: number, targetPayerName?: string | null }
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

function cleanPayer(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, 30) : null;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const sourceTableId = Number(id);
    const body = await req.json();
    const selection: Array<{ itemId: number; quantity: number }> = Array.isArray(body.items) ? body.items : [];
    const targetTableId = body.targetTableId != null ? Number(body.targetTableId) : sourceTableId;
    const targetPayer = cleanPayer(body.targetPayerName);

    if (isNaN(sourceTableId) || isNaN(targetTableId)) {
      return NextResponse.json({ error: "Neplatné ID stolu" }, { status: 400 });
    }
    if (selection.length === 0) {
      return NextResponse.json({ error: "Nejsou vybrané žádné položky" }, { status: 400 });
    }

    const sourceOrder = await prisma.order.findFirst({
      where: { tableId: sourceTableId, status: "open" },
      include: { items: true },
    });
    if (!sourceOrder) {
      return NextResponse.json({ error: "Stůl nemá otevřený účet" }, { status: 400 });
    }

    const sameTable = targetTableId === sourceTableId;
    if (!sameTable) {
      const target = await prisma.table.findUnique({ where: { id: targetTableId } });
      if (!target || target.deletedAt) {
        return NextResponse.json({ error: "Cílový stůl neexistuje" }, { status: 404 });
      }
    }

    await prisma.$transaction(async (tx) => {
      // Cílový otevřený účet (na stejném stole je to ten zdrojový)
      let targetOrderId = sourceOrder.id;
      if (!sameTable) {
        const existing = await tx.order.findFirst({ where: { tableId: targetTableId, status: "open" } });
        targetOrderId = existing
          ? existing.id
          : (await tx.order.create({ data: { tableId: targetTableId, status: "open" } })).id;
        await tx.table.update({ where: { id: targetTableId }, data: { status: "occupied" } });
      }

      for (const sel of selection) {
        const item = sourceOrder.items.find((i) => i.id === Number(sel.itemId));
        const qty = Math.min(Math.floor(Number(sel.quantity) || 0), item?.quantity ?? 0);
        if (!item || qty <= 0) continue;
        // Na stejném stole jen u jiného hosta – jinak není co dělat
        if (sameTable && item.payerName === targetPayer) continue;

        // 1. Odebrat kusy ze zdroje
        if (qty >= item.quantity) {
          await tx.orderItem.delete({ where: { id: item.id } });
        } else {
          await tx.orderItem.update({ where: { id: item.id }, data: { quantity: item.quantity - qty } });
        }

        // 2. Přidat do cíle – sloučit se stejnou položkou, pokud tam už je
        await addToOrder(tx, targetOrderId, {
          productId: item.productId,
          productName: item.productName,
          unitPrice: item.unitPrice,
          status: item.status,
          note: item.note,
          payerName: sameTable ? targetPayer : item.payerName,
          quantity: qty,
        });
      }

      // 3. Prázdný zdrojový účet zavřít a stůl uvolnit
      if (!sameTable) {
        const left = await tx.orderItem.count({ where: { orderId: sourceOrder.id } });
        if (left === 0) {
          await tx.order.delete({ where: { id: sourceOrder.id } });
          await tx.table.update({ where: { id: sourceTableId }, data: { status: "open" } });
        }
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Chyba při přesunu položek:", error);
    return NextResponse.json({ error: "Chyba při přesunu položek" }, { status: 500 });
  }
}

async function addToOrder(
  tx: Tx,
  orderId: number,
  data: {
    productId: number | null;
    productName: string;
    unitPrice: number;
    status: string;
    note: string | null;
    payerName: string | null;
    quantity: number;
  }
) {
  const same = await tx.orderItem.findFirst({
    where: {
      orderId,
      productId: data.productId,
      productName: data.productName,
      unitPrice: data.unitPrice,
      status: data.status,
      note: data.note,
      payerName: data.payerName,
    },
  });
  if (same) {
    await tx.orderItem.update({ where: { id: same.id }, data: { quantity: same.quantity + data.quantity } });
  } else {
    await tx.orderItem.create({ data: { orderId, ...data } });
  }
}
