import { NextResponse } from "next/server";
import { isKitchenItem } from "@/lib/kitchen";
import { prisma } from "@/lib/prisma";
import { pragueToday } from "@/lib/reservations";

export const dynamic = "force-dynamic";

// Všechna dnešní jídla (i z už zaplacených účtů) – pro "Souhrn dne" v kuchyni
export async function GET() {
  const today = pragueToday();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" });

  const items = await prisma.orderItem.findMany({
    where: {
      createdAt: { gte: new Date(Date.now() - 26 * 60 * 60 * 1000) },
      order: { status: { not: "cancelled" } },
    },
    include: { product: true },
  });

  const counts: Record<string, number> = {};
  let totalPortions = 0;
  for (const item of items) {
    if (day.format(item.createdAt) !== today || !isKitchenItem(item)) continue;
    const name = item.productName.trim();
    counts[name] = (counts[name] || 0) + item.quantity;
    totalPortions += item.quantity;
  }

  const sortedItems = Object.entries(counts)
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity);

  return NextResponse.json({ sortedItems, totalPortions });
}
