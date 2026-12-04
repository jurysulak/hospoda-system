"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cinzel } from "next/font/google";
import { renderVoucher } from "@/lib/voucherImage";

// Písmo jako v návrhu poukázky
const cinzel = Cinzel({ subsets: ["latin", "latin-ext"], weight: ["400", "700"] });

type Voucher = { id: number; amount: number; validUntil: string; note: string | null; redeemedAt: string | null; createdAt: string; saleMethod: string; redeemedPaymentId: number | null };

const SALE = { CASH: "💵 Hotově", CARD: "💳 Kartou", FREE: "🎁 Zdarma (dárek)" } as const;

const inputCls = "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-800";
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const czDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d}. ${m}. ${y}`;
};
const num = (id: number) => String(id).padStart(4, "0");

export default function VouchersPage() {
  const inYear = new Date();
  inYear.setFullYear(inYear.getFullYear() + 1);
  const [amount, setAmount] = useState("");
  const [validUntil, setValidUntil] = useState(ymd(inYear));
  const [note, setNote] = useState("");
  // Jak byla poukázka zaplacena: hotově/kartou = tržba + EET, zdarma = dárek od hospody
  const [saleMethod, setSaleMethod] = useState<keyof typeof SALE>("CASH");
  const [list, setList] = useState<Voucher[]>([]);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ v: Voucher; url: string } | null>(null);

  const load = async () => {
    const res = await fetch("/api/vouchers", { cache: "no-store" });
    if (res.ok) setList(await res.json());
  };
  useEffect(() => {
    load();
  }, []);

  const show = async (v: Voucher) => {
    try {
      setPreview({ v, url: await renderVoucher(v, cinzel.style.fontFamily) });
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const create = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount), validUntil, note, saleMethod }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return alert(data.error || "Nepodařilo se vytvořit poukázku");
      setAmount("");
      setNote("");
      await load();
      await show(data);
    } finally {
      setBusy(false);
    }
  };

  const call = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    await load();
    setBusy(false);
  };

  const today = ymd(new Date());
  const status = (v: Voucher) =>
    v.redeemedAt ? { t: "Uplatněná", c: "bg-slate-200 text-slate-600" } : v.validUntil.slice(0, 10) < today ? { t: "Prošlá", c: "bg-red-100 text-red-700" } : { t: "Platná", c: "bg-emerald-100 text-emerald-800" };

  return (
    <main className="min-h-screen bg-slate-100 p-3 sm:p-6 select-none">
      {/* Tisk: jen poukázka přes celou stránku A5 na šířku */}
      <style>{`
        @page { size: A5 landscape; margin: 0; }
        @media print {
          body * { visibility: hidden !important; }
          #voucher-print, #voucher-print * { visibility: visible !important; }
          #voucher-print { position: fixed; inset: 0; display: flex !important; align-items: center; justify-content: center; background: white; }
          #voucher-print img { width: 100%; height: auto; }
        }
      `}</style>
      {preview && (
        <div id="voucher-print" className="hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview.url} alt="" />
        </div>
      )}

      <div className="mx-auto max-w-5xl space-y-4">
        <header className="flex items-center gap-2 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <Link href="/" className="rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">← Zpět</Link>
          <h1 className={`${cinzel.className} text-xl font-bold text-emerald-950`}>🎁 Dárkové poukázky</h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Nová poukázka */}
          <section className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-500">Nová poukázka</h2>
            <label className="block">
              <span className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Hodnota (Kč)</span>
              <input className={inputCls} inputMode="numeric" placeholder="např. 1000" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[300, 500, 1000, 1500, 2000].map((a) => (
                <button key={a} type="button" onClick={() => setAmount(String(a))}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${amount === String(a) ? "bg-emerald-900 text-white border-emerald-900" : "bg-white text-slate-700 border-slate-200"}`}>
                  {a.toLocaleString("cs-CZ")} Kč
                </button>
              ))}
            </div>
            <label className="block">
              <span className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Platnost do</span>
              <input type="date" className={inputCls} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </label>
            <label className="block">
              <span className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Pro koho / poznámka (netiskne se)</span>
              <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div>
              <span className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Zaplaceno</span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(SALE) as (keyof typeof SALE)[]).map((k) => (
                  <button key={k} type="button" onClick={() => setSaleMethod(k)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${saleMethod === k ? "bg-emerald-900 text-white border-emerald-900" : "bg-white text-slate-700 border-slate-200"}`}>
                    {SALE[k]}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10px] text-slate-400">Hotově/kartou se zapíše do tržeb (a EET). Při placení stolu poukázkou se už znovu nepočítá.</p>
            </div>
            <button disabled={busy || !amount || !validUntil} onClick={create}
              className="w-full rounded-xl bg-emerald-900 hover:bg-emerald-950 text-white py-3 text-sm font-bold cursor-pointer disabled:opacity-50">
              🎁 Vytvořit poukázku
            </button>
          </section>

          {/* Vydané poukázky */}
          <section className="lg:col-span-3 rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <h2 className="px-4 py-3 text-sm font-black uppercase tracking-wider text-slate-500 border-b border-slate-100">Vydané poukázky</h2>
            {list.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Zatím žádné poukázky.</p>}
            <ul className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
              {list.map((v) => {
                const s = status(v);
                return (
                  <li key={v.id} className="flex items-center gap-3 px-4 py-2.5">
                    <button onClick={() => show(v)} className="min-w-0 flex-1 text-left cursor-pointer">
                      <span className="block text-sm font-bold text-slate-900">
                        č. {num(v.id)} · {v.amount.toLocaleString("cs-CZ")} Kč
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        platí do {czDate(v.validUntil)} · {SALE[v.saleMethod as keyof typeof SALE] ?? v.saleMethod}
                        {v.note && ` · ${v.note}`}
                        {v.redeemedAt && ` · uplatněna ${new Date(v.redeemedAt).toLocaleDateString("cs-CZ")}`}
                      </span>
                    </button>
                    <span className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-black uppercase ${s.c}`}>{s.t}</span>
                    {v.redeemedPaymentId ? (
                      <span className="shrink-0 text-[10px] font-bold text-slate-400">u stolu</span>
                    ) : (
                      <button disabled={busy} onClick={() => (v.redeemedAt || confirm(`Uplatnit poukázku č. ${num(v.id)} (${v.amount} Kč)?`)) && call(`/api/vouchers/${v.id}`, "PATCH", { redeemed: !v.redeemedAt })}
                        className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                        {v.redeemedAt ? "Vrátit" : "Uplatnit"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      {/* Náhled poukázky s tiskem a stažením */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 print:hidden" onClick={() => setPreview(null)}>
          <div className="w-full max-w-3xl rounded-3xl bg-white p-4 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview.url} alt={`Poukázka č. ${num(preview.v.id)}`} className="w-full rounded-xl" />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => window.print()} className="rounded-xl bg-emerald-900 text-white px-5 py-3 text-sm font-bold cursor-pointer">🖨️ Vytisknout</button>
              <a href={preview.url} download={`poukaz-${num(preview.v.id)}.jpg`} className="rounded-xl bg-slate-900 text-white px-5 py-3 text-sm font-bold">⬇️ Stáhnout</a>
              {!preview.v.redeemedAt && (
                <button onClick={async () => confirm(preview.v.saleMethod === "FREE" ? "Zrušit tuto poukázku?" : "Zrušit tuto poukázku? Její prodej se stornuje i v tržbách (a EET).") && (await call(`/api/vouchers/${preview.v.id}`, "DELETE"), setPreview(null))}
                  className="rounded-xl bg-red-50 text-red-700 px-4 py-3 text-sm font-bold cursor-pointer">Zrušit poukázku</button>
              )}
              <button onClick={() => setPreview(null)} className="ml-auto rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold cursor-pointer">Zavřít</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
