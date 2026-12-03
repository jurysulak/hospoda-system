import { NextResponse } from "next/server";
import { getMenu } from "@/lib/menu";

export const dynamic = "force-dynamic";

// Veřejný lístek pro web hospody (jen viditelné položky). ?all=1 = i skryté, pro správu v pokladně.
export async function GET(req: Request) {
  try {
    const all = new URL(req.url).searchParams.get("all") === "1";
    const sections = await getMenu(!all);
    return NextResponse.json(sections, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": all ? "no-store" : "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("Chyba při načítání lístku:", error);
    return NextResponse.json({ error: "Nepodařilo se načíst lístek" }, { status: 500 });
  }
}
