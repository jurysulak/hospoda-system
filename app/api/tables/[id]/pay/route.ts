// app/api/tables/[id]/pay/route.ts
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NextResponse, after } from "next/server";
import { sendNewAndFlush } from "@/lib/eet/send";
import { createSaleEetRecord } from "@/lib/eet/record";
import { pragueToday } from "@/lib/reservations";

export const dynamic = "force-dynamic";

class VoucherError extends Error {}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const tableId = Number(id);
    const body = await req.json();

    const { paymentMethod = "CASH" } = body;
    const selectedItems = body.splitItems || body.items;
    // Dárková poukázka (číslo = id) – odečte se z účtu, zbytek se platí normálně
    const voucherId = Number(body.voucherId) > 0 ? Number(body.voucherId) : null;

    if (isNaN(tableId)) {
      return NextResponse.json({ error: "Neplatné ID stolu" }, { status: 400 });
    }

    // Najít otevřenou objednávku stolu včetně položek
    const order = await prisma.order.findFirst({
      where: {
        tableId,
        status: "open",
      },
      include: {
        items: true,
      },
    });

    if (!order || order.items.length === 0) {
      return NextResponse.json(
        { error: "Stůl nemá žádnou otevřenou objednávku k zaplacení" },
        { status: 400 }
      );
    }

    const isPartialPay =
      Array.isArray(selectedItems) && selectedItems.length > 0;

    let paymentAmount = 0;
    const paidItemsData: Array<{
      productId: number | null;
      productName: string;
      unitPrice: number;
      quantity: number;
      status: string;
      note: string | null;
      payerName: string | null;
    }> = [];

    if (isPartialPay) {
      for (const sel of selectedItems) {
        const item = order.items.find((i) => i.id === sel.itemId);
        if (item && sel.quantity > 0) {
          const qty = Math.min(sel.quantity, item.quantity);
          paymentAmount += item.unitPrice * qty;
          paidItemsData.push({
            productId: item.productId,
            productName: item.productName,
            unitPrice: item.unitPrice,
            quantity: qty,
            // Zachovat stav, poznámku a hosta – kvůli kopii účtenky a vrácení při stornu
            status: item.status,
            note: item.note,
            payerName: item.payerName,
          });
        }
      }
    } else {
      paymentAmount = order.items.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0
      );
    }

    if (paymentAmount <= 0) {
      return NextResponse.json(
        { error: "Částka k zaplacení musí být větší než 0 Kč" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // Platba (+ případné uplatnění poukázky a záznam EET) k danému účtu
      const createPayment = async (orderId: number) => {
        let voucherAmount = 0;
        if (voucherId) {
          const v = await tx.voucher.findUnique({ where: { id: voucherId } });
          if (!v) throw new VoucherError("Poukázka neexistuje");
          if (v.redeemedAt) throw new VoucherError("Poukázka už byla uplatněna");
          if (v.validUntil.toISOString().slice(0, 10) < pragueToday()) throw new VoucherError("Poukázce vypršela platnost");
          // Poukázka je jednorázová – když je účet menší, zbytek propadá
          voucherAmount = Math.min(v.amount, paymentAmount);
        }
        const payment = await tx.payment.create({
          data: {
            orderId,
            amount: paymentAmount,
            paymentMethod: paymentAmount - voucherAmount > 0 ? paymentMethod : "VOUCHER",
            voucherAmount,
            voucherId,
          },
        });
        if (voucherId) {
          const used = await tx.voucher.updateMany({
            where: { id: voucherId, redeemedAt: null },
            data: { redeemedAt: new Date(), redeemedPaymentId: payment.id },
          });
          if (used.count === 0) throw new VoucherError("Poukázka už byla uplatněna");
        }
        const eetId = await createSaleEetRecord(tx as Prisma.TransactionClient, payment);
        return { payment, eetId };
      };

      if (isPartialPay) {
        // 1. Vytvoříme samostatnou uzavřenou objednávku jen pro tyto zaplacené kusy
        const paidOrder = await tx.order.create({
          data: {
            tableId,
            status: "closed",
            closedAt: new Date(),
            items: {
              create: paidItemsData,
            },
          },
        });

        // 2. Navážeme platbu přímo na tuto novou objednávku (pro přesné kopie účtenek)
        const paid = await createPayment(paidOrder.id);

        // 3. Z původního stolu odečteme zaplacené kusy
        for (const sel of selectedItems) {
          const item = order.items.find((i) => i.id === sel.itemId);
          if (item) {
            const remainingQty = item.quantity - sel.quantity;
            if (remainingQty <= 0) {
              await tx.orderItem.delete({
                where: { id: item.id },
              });
            } else {
              await tx.orderItem.update({
                where: { id: item.id },
                data: { quantity: remainingQty },
              });
            }
          }
        }

        // 4. Pokud na stole nezbylo vůbec nic, uzavřeme i původní objednávku
        const remainingCount = await tx.orderItem.count({
          where: { orderId: order.id },
        });

        if (remainingCount === 0) {
          await tx.order.update({
            where: { id: order.id },
            data: {
              status: "closed",
              closedAt: new Date(),
            },
          });
          await tx.table.update({
            where: { id: tableId },
            data: { status: "open" },
          });
        }

        return paid;
      } else {
        // Platba celého stolu najednou
        const paid = await createPayment(order.id);

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "closed",
            closedAt: new Date(),
          },
        });

        await tx.table.update({
          where: { id: tableId },
          data: { status: "open" },
        });

        return paid;
      }
    });

    // EET: odeslání až po odpovědi, ať obsluha nečeká na finanční správu
    if (result.eetId !== null) after(() => sendNewAndFlush(result.eetId!));

    return NextResponse.json({ success: true, payment: result.payment });
  } catch (error) {
    if (error instanceof VoucherError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Chyba při platbě:", error);
    return NextResponse.json(
      { error: "Chyba při zpracování platby" },
      { status: 500 }
    );
  }
}
