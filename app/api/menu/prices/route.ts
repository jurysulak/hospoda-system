import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Aktuální ceny produktů pro web hospody: { "<id produktu>": cena }
export async function GET() {
  try {
    const products = await prisma.product.findMany({ where: { isActive: true }, select: { id: true, price: true } });
    return NextResponse.json(Object.fromEntries(products.map((p) => [p.id, p.price])), {
      headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    console.error("Chyba při načítání cen:", error);
    return NextResponse.json({ error: "Nepodařilo se načíst ceny" }, { status: 500 });
  }
}
