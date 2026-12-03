"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

// Zámek obrazovky PINem (stejný PIN jako Denní souhrn – uložený v prohlížeči, výchozí 1234)
export default function PinGate({ title, children }: { title: string; children: ReactNode }) {
  const [pin, setPin] = useState("");
  const [ok, setOk] = useState(false);
  const [error, setError] = useState(false);

  if (ok) return <>{children}</>;

  const press = (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError(false);
    if (next.length === 4) {
      const saved = localStorage.getItem("summary_pin") || "1234";
      if (next === saved) setOk(true);
      else {
        setError(true);
        setTimeout(() => setPin(""), 600);
      }
    }
  };

  const key = "h-16 rounded-2xl bg-slate-700/80 hover:bg-slate-600 active:scale-95 text-2xl font-black text-white transition cursor-pointer";
  return (
    <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-xs rounded-3xl bg-slate-800 p-6 shadow-2xl border border-slate-700 text-center space-y-6">
        <div>
          <div className="w-14 h-14 bg-amber-500/20 text-amber-400 rounded-2xl flex items-center justify-center text-2xl mx-auto mb-3">🔒</div>
          <h1 className="text-xl font-black text-white">{title}</h1>
          <p className="text-xs text-slate-400 mt-1">Zadej 4místný PIN kód</p>
        </div>
        <div className="flex justify-center gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`w-4 h-4 rounded-full transition-all ${error ? "bg-red-500" : pin.length > i ? "bg-amber-400" : "bg-slate-700"}`} />
          ))}
        </div>
        {error && <p className="text-red-400 text-xs font-bold -mt-2">Nesprávný PIN kód</p>}
        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
            <button key={n} type="button" onClick={() => press(n)} className={key}>{n}</button>
          ))}
          <Link href="/" className="h-16 rounded-2xl bg-slate-700/40 hover:bg-slate-700 text-xs font-bold text-slate-400 flex items-center justify-center">Zpět</Link>
          <button type="button" onClick={() => press("0")} className={key}>0</button>
          <button type="button" onClick={() => { setPin((p) => p.slice(0, -1)); setError(false); }} className="h-16 rounded-2xl bg-red-950/40 hover:bg-red-900/60 text-lg font-black text-red-400 cursor-pointer">⌫</button>
        </div>
      </div>
    </main>
  );
}
