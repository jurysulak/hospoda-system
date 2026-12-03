import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { expenseData } from "@/lib/expenses";

export const dynamic = "force-dynamic";

// Výdaje za měsíc (?year=2026&month=12) + součty podle kategorie
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const now = new Date();
  const year = Number(sp.get("year")) || now.getFullYear();
  const month = Number(sp.get("month")) || now.getMonth() + 1;
  const expenses = await prisma.expense.findMany({
    where: { date: { gte: new Date(year, month - 1, 1), lt: new Date(year, month, 1) } },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  const byCategory: Record<string, number> = {};
  for (const e of expenses) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  return NextResponse.json({
    year,
    month,
    total: expenses.reduce((s, e) => s + e.amount, 0),
    byCategory,
    // URL souboru se ven nedává – soubor jde jen přes /api/expenses/[id]/file
    expenses: expenses.map(({ fileUrl, ...e }) => ({ ...e, hasFile: !!fileUrl })),
  });
}

export async function POST(req: Request) {
  const parsed = expenseData(await req.json().catch(() => ({})));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const expense = await prisma.expense.create({ data: parsed.data });
  return NextResponse.json({ id: expense.id }, { status: 201 });
}
