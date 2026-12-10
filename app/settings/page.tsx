"use client";

import { useState } from "react";
import Link from "next/link";

const FIELDS = [
  ["code", "Současný PIN"],
  ["newPin", "Nový PIN (4 až 8 číslic)"],
  ["repeat", "Nový PIN znovu"],
] as const;

const EMPTY = { code: "", newPin: "", repeat: "" };

// Změna jednotného PINu (storno, souhrn, výdaje)
export default function SettingsPage() {
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(form.newPin)) return setMsg({ ok: false, text: "Nový PIN musí mít 4 až 8 číslic" });
    if (form.newPin !== form.repeat) return setMsg({ ok: false, text: "Nové PINy se neshodují" });
    setBusy(true);
    try {
      const res = await fetch("/api/pin", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: form.code, newPin: form.newPin }),
      });
      if (res.ok) {
        setForm(EMPTY);
        setMsg({ ok: true, text: "✓ PIN je změněný na všech zařízeních" });
      } else {
        setMsg({ ok: false, text: (await res.json().catch(() => ({}))).error || "PIN se nepodařilo změnit" });
      }
    } catch {
      setMsg({ ok: false, text: "Chyba spojení se serverem" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 p-4 sm:p-6 select-none">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition">
            ← Zpět
          </Link>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">🔒 Změna PINu</h1>
        </div>

        <form onSubmit={save} className="rounded-3xl bg-white p-6 shadow-xs border border-slate-200 space-y-4">
          <p className="text-sm text-slate-600">Jeden PIN platí pro storno, denní souhrn i výdaje.</p>
          {FIELDS.map(([k, label]) => (
            <label key={k} className="block">
              <span className="block text-xs font-bold text-slate-700 mb-1">{label}</span>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                value={form[k]}
                onChange={(e) => { setMsg(null); setForm({ ...form, [k]: e.target.value.replace(/\D/g, "") }); }}
                className="w-full text-center tracking-widest font-mono text-lg font-bold border border-slate-200 rounded-xl px-3 py-3 bg-slate-50 outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>
          ))}
          {msg && <p className={`text-sm font-bold ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
          <button type="submit" disabled={busy || !form.code || !form.newPin || !form.repeat}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition cursor-pointer disabled:opacity-40">
            {busy ? "Ukládám…" : "Změnit PIN"}
          </button>
        </form>
      </div>
    </main>
  );
}
