import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { businessDate, businessMonthRange, pragueClock } from "@/lib/businessDay";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const now = new Date();
        const year = parseInt(searchParams.get("year") || String(now.getFullYear()), 10);
        const month = parseInt(searchParams.get("month") || String(now.getMonth() + 1), 10); // 1 - 12

        // Výdaje: kalendářní měsíc. Tržby: obchodní dny měsíce (směna přes půlnoc patří do dne, kdy začala)
        const startOfMonth = new Date(year, month - 1, 1, 0, 0, 0, 0);
        const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999);

        const payments = await prisma.payment.findMany({
            where: {
                createdAt: businessMonthRange(year, month),
                // Stornované platby se do tržeb nezapočítávají
                cancelledAt: null,
            },
            include: {
                order: {
                    include: {
                        table: true,
                        items: true,
                    },
                },
            },
            orderBy: { createdAt: "asc" },
        });

        // Denní agregace (klíč: "YYYY-MM-DD")
        const dailyMap: Record<
            string,
            {
                date: string;
                day: number;
                total: number;
                cash: number;
                card: number;
                count: number;
                payments: any[];
            }
        > = {};

        let monthTotal = 0;
        let monthCash = 0;
        let monthCard = 0;
        let monthVoucher = 0; // uhrazeno poukázkami (není tržba)
        // Prodej podle položek za celý měsíc (pro tisk měsíčního souhrnu)
        const productMap: Record<string, { productName: string; totalQuantity: number; totalAmount: number }> = {};

        // Konzumace personálu se do tržeb nepočítá – má vlastní součet
        let staffTotal = 0;
        let staffCount = 0;
        const staffByDay: Record<string, number> = {};

        for (const p of payments) {
            const d = new Date(p.createdAt);
            const dateKey = businessDate(d); // YYYY-MM-DD (obchodní den)
            const dayNum = Number(dateKey.slice(8, 10));

            if (p.order?.table?.name === "Personál") {
                staffTotal += p.amount;
                staffCount += 1;
                staffByDay[dateKey] = (staffByDay[dateKey] ?? 0) + p.amount;
                continue;
            }

            for (const it of p.order?.items ?? []) {
                const row = (productMap[it.productName] ??= { productName: it.productName, totalQuantity: 0, totalAmount: 0 });
                row.totalQuantity += it.quantity;
                row.totalAmount += it.quantity * it.unitPrice;
            }

            if (!dailyMap[dateKey]) {
                dailyMap[dateKey] = {
                    date: dateKey,
                    day: dayNum,
                    total: 0,
                    cash: 0,
                    card: 0,
                    count: 0,
                    payments: [],
                };
            }

            // Tržba = co host zaplatil hotově/kartou; část uhrazená poukázkou se počítá zvlášť
            // (tržbou byla už při prodeji poukázky)
            const paid = p.amount - p.voucherAmount;
            monthVoucher += p.voucherAmount;
            dailyMap[dateKey].total += paid;
            dailyMap[dateKey].count += 1;
            monthTotal += paid;

            if (p.paymentMethod === "CARD") {
                dailyMap[dateKey].card += paid;
                monthCard += paid;
            } else {
                dailyMap[dateKey].cash += paid;
                monthCash += paid;
            }

            dailyMap[dateKey].payments.push({
                id: p.id,
                amount: p.amount,
                voucherAmount: p.voucherAmount,
                method: p.paymentMethod || "CASH",
                tableName: p.order?.table?.name || "Stůl",
                time: pragueClock(d),
                createdAt: d.toISOString(),
                receiptNumber: (p as any).receiptNumber || `#${p.id}`,
            });
        }

        return NextResponse.json({
            year,
            month,
            monthTotal,
            monthCash,
            monthCard,
            monthVoucher,
            paymentCount: payments.length - staffCount,
            staffTotal,
            staffCount,
            staffByDay,
            days: dailyMap,
            byProduct: Object.values(productMap).sort((a, b) => b.totalAmount - a.totalAmount),
            // Výdaje za měsíc (pro tisk měsíčního souhrnu: tržba − výdaje)
            expensesTotal:
                (await prisma.expense.aggregate({
                    where: { date: { gte: startOfMonth, lte: endOfMonth } },
                    _sum: { amount: true },
                }))._sum.amount ?? 0,
        });
    } catch (error: any) {
        console.error("Chyba při načítání kalendáře tržeb:", error);
        return NextResponse.json(
            { error: "Nepodařilo se načíst kalendář tržeb" },
            { status: 500 }
        );
    }
}