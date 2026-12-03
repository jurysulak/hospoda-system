import { prisma } from "@/lib/prisma";
import { dayRange, pragueToday } from "@/lib/reservations";

export const dynamic = "force-dynamic";

export default async function Home() {
  // Rezervace: nové žádosti z webu a dnešní potvrzené (když DB neodpoví, ukáže se tlačítko bez čísel)
  const [newCount, todayCount] = await Promise.all([
    prisma.reservation.count({ where: { status: "NEW" } }),
    prisma.reservation.count({ where: { status: "CONFIRMED", date: dayRange(pragueToday()) } }),
  ]).catch(() => [0, 0]);

  return (
    <main className="min-h-screen bg-slate-200 p-4 md:p-6 select-none">
      <div className="mx-auto flex min-h-[85vh] max-w-5xl flex-col justify-center space-y-8">
        {/* Hlavička */}
        <div className="rounded-3xl bg-white p-8 text-center shadow-sm">
          <h1 className="text-5xl font-bold tracking-tight">Hospoda systém</h1>
          <p className="mt-3 text-xl text-slate-600">Vyber sekci nebo stůl</p>
        </div>

        {/* Rychlý BAR a Stůl Personál vedle sebe */}
        <div className="flex flex-wrap items-center justify-center gap-4 mb-6">
          {/* BAR */}
          <a
            href="/api/bar"
            className="inline-flex items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-100 hover:bg-amber-200/80 px-6 py-3 shadow-xs transition active:scale-95"
          >
            <span className="text-2xl">🍺</span>
            <span className="text-lg font-black text-amber-950">Rychlý BAR</span>
            <span className="text-xs font-bold text-amber-800 bg-amber-200/80 px-2 py-0.5 rounded-lg">
              Rychlý prodej
            </span>
          </a>

          {/* PERSONÁL */}
          <div className="flex items-center gap-1.5">
            <a
              href="/api/staff"
              className="inline-flex items-center gap-3 rounded-2xl border-2 border-indigo-400 bg-indigo-100 hover:bg-indigo-200/80 px-6 py-3 shadow-xs transition active:scale-95"
            >
              <span className="text-2xl">👔</span>
              <span className="text-lg font-black text-indigo-950">Personál</span>
              <span className="text-xs font-bold text-indigo-800 bg-indigo-200/80 px-2 py-0.5 rounded-lg">
                Mimo tržbu
              </span>
            </a>

            <a
              href="/staff-history"
              title="Historie konzumace personálu"
              className="rounded-2xl border-2 border-indigo-300 bg-white hover:bg-indigo-50 p-3 text-indigo-900 font-bold transition active:scale-95 shadow-xs"
            >
              📋
            </a>
          </div>

          {/* POUKÁZKY – menší políčko bokem */}
          <a
            href="/vouchers"
            className="inline-flex items-center gap-2 rounded-2xl border-2 border-emerald-700 bg-emerald-900 hover:bg-emerald-950 px-4 py-3 shadow-xs transition active:scale-95"
          >
            <span className="text-xl">🎁</span>
            <span className="text-base font-bold text-amber-100">Poukázky</span>
          </a>
        </div>

        {/* Rezervace – kalendář, žádosti z webu */}
        <a
          href="/reservations"
          className="flex flex-wrap items-center justify-center gap-3 rounded-3xl border-2 border-purple-300 bg-purple-100 hover:bg-purple-200/70 px-6 py-4 shadow-sm transition active:scale-[0.99]"
        >
          <span className="text-3xl">📅</span>
          <span className="text-2xl font-bold text-purple-950">Rezervace</span>
          <span className="rounded-lg bg-white/80 px-2.5 py-1 text-sm font-bold text-purple-900">Dnes: {todayCount}</span>
          {newCount > 0 && (
            <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-sm font-black text-amber-950 animate-pulse">
              🔔 {newCount} {newCount === 1 ? "nová z webu" : "nové z webu"}
            </span>
          )}
        </a>

        {/* Hlavní sekce místností */}
        <div className="grid gap-6 sm:grid-cols-3">
          <a
            href="/section/vnitrek"
            className="flex min-h-[190px] flex-col items-center justify-center rounded-3xl border-2 border-blue-300 bg-blue-100 p-6 text-center shadow-sm transition active:scale-[0.99] hover:bg-blue-200/70"
          >
            <span className="text-4xl mb-2">🏠</span>
            <span className="text-3xl font-bold text-blue-950">Vnitřek</span>
          </a>

          <a
            href="/section/zahradka"
            className="flex min-h-[190px] flex-col items-center justify-center rounded-3xl border-2 border-green-300 bg-green-100 p-6 text-center shadow-sm transition active:scale-[0.99] hover:bg-green-200/70"
          >
            <span className="text-4xl mb-2">🌳</span>
            <span className="text-3xl font-bold text-green-950">Zahrádka</span>
          </a> 

          <a
            href="/section/salonek"
            className="flex min-h-[190px] flex-col items-center justify-center rounded-3xl border-2 border-purple-300 bg-purple-100 p-6 text-center shadow-sm transition active:scale-[0.99] hover:bg-purple-200/70"
          >
            <span className="text-4xl mb-2">🛋️</span>
            <span className="text-3xl font-bold text-purple-950">Salónek</span>
          </a>
        </div>

        {/* Spodní panel rychlých odkazů */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          <a
            href="/kitchen"
            className="rounded-2xl bg-amber-600 hover:bg-amber-700 flex items-center justify-center text-center leading-tight px-2 py-4 text-base font-semibold text-white shadow-sm transition active:scale-95"
          >
            👨‍🍳 Kuchyně (KDS)
          </a>

          <a
            href="/payments"
            className="rounded-2xl bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-center leading-tight px-2 py-4 text-base font-semibold text-white shadow-sm transition active:scale-95"
          >
            Historie plateb
          </a>

          <a
            href="/summary"
            className="rounded-2xl bg-green-600 hover:bg-green-700 flex items-center justify-center text-center leading-tight px-2 py-4 text-base font-semibold text-white shadow-sm transition active:scale-95"
          >
            Denní souhrn
          </a>

          <a
            href="/products"
            className="rounded-2xl bg-blue-600 hover:bg-blue-700 flex items-center justify-center text-center leading-tight px-2 py-4 text-base font-semibold text-white shadow-sm transition active:scale-95"
          >
            Správa produktů
          </a>

          <a
            href="/expenses"
            className="rounded-2xl bg-rose-600 hover:bg-rose-700 flex items-center justify-center text-center leading-tight px-2 py-4 text-base font-semibold text-white shadow-sm transition active:scale-95"
          >
            🧾 Výdaje
          </a>

          <a
            href="/menu"
            className="rounded-2xl bg-stone-700 hover:bg-stone-800 flex items-center justify-center text-center leading-tight px-2 py-4 text-base font-semibold text-white shadow-sm transition active:scale-95"
          >
            📜 Lístek
          </a>

          <a
            href="/stock"
            className="rounded-2xl bg-amber-700 hover:bg-amber-800 flex items-center justify-center text-center leading-tight px-2 py-4 text-base font-semibold text-white shadow-sm transition active:scale-95"
          >
            Sklad
          </a>
        </div>
      </div>
    </main>
  );
}