import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date"); // formát YYYY-MM-DD

    // Pokud datum není zadáno, vezme se dnešek
    const targetDate = dateParam ? new Date(dateParam) : new Date();

    const startOfDay = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      0,
      0,
      0,
      0
    );
    const endOfDay = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      23,
      59,
      59,
      999
    );

    const payments = await prisma.payment.findMany({
      where: {
        createdAt: {
          gte: startOfDay,
          lte: endOfDay,
        },
        // Stornované platby se do tržeb nezapočítávají
        cancelledAt: null,
        // Vyřazení stolu Personál z tržeb a denního souhrnu
        order: {
          table: {
            name: {
              not: "Personál",
            },
          },
        },
      },
      include: {
        order: {
          include: {
            table: true,
            items: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Výpočty souhrnů
    let cashTotal = 0;
    let cardTotal = 0;
    let totalAmount = 0;
    const byTableMap: Record<string, number> = {};

    for (const payment of payments) {
      // Část uhrazená dárkovou poukázkou není tržba (tou byl prodej poukázky)
      const paid = payment.amount - payment.voucherAmount;
      totalAmount += paid;

      if (payment.paymentMethod === "CARD") {
        cardTotal += paid;
      } else {
        // Vše ostatní považujeme za hotovost (CASH)
        cashTotal += paid;
      }

      const tableName = payment.order.table?.name || "Neznámý stůl";
      byTableMap[tableName] = (byTableMap[tableName] || 0) + payment.amount;
    }

    const byTable = Object.entries(byTableMap).map(([tableName, amount]) => ({
      tableName,
      amount,
    }));

    return NextResponse.json({
      date: startOfDay.toISOString().split("T")[0],
      totalAmount,
      cashTotal,
      cardTotal,
      paymentCount: payments.length,
      payments,
      byTable,
    });
  } catch (error) {
    console.error("Chyba při načítání souhrnu plateb:", error);
    return NextResponse.json(
      { error: "Chyba při načítání tržeb" },
      { status: 500 }
    );
  }
}