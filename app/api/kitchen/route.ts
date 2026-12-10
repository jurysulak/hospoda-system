// app/api/kitchen/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isKitchenItem } from "@/lib/kitchen";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const openOrders = await prisma.order.findMany({
      where: {
        status: "open",
      },
      include: {
        table: true,
        items: {
          include: {
            product: true,
          },
          orderBy: { id: "asc" },
        },
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    const kitchenTickets = openOrders
      .map((order) => {
        const foodItems = order.items.filter(isKitchenItem);
        // Čekání se počítá od první nevydané položky, ne od otevření účtu (pivo může být o hodiny dřív)
        const waiting = foodItems.filter((i) => i.status !== "DONE");
        const since = (waiting.length > 0 ? waiting : foodItems).map((i) => i.createdAt.getTime());

        return {
          orderId: order.id,
          tableName: order.table?.name ?? `Stůl ${order.tableId}`,
          section: order.table?.section ?? "Vnitřek",
          createdAt: since.length > 0 ? new Date(Math.min(...since)) : order.createdAt,
          items: foodItems.map((item) => ({
            id: item.id,
            name: item.productName,
            quantity: item.quantity,
            status: item.status || "PENDING",
            note: item.note || null,
          })),
        };
      })
      .filter((ticket) => ticket.items.length > 0);

    return NextResponse.json(kitchenTickets, { status: 200 });
  } catch (error: any) {
    console.error("Chyba při načítání kuchyně:", error);
    return NextResponse.json(
      { error: "Chyba načítání dat kuchyně", details: error?.message },
      { status: 500 }
    );
  }
}