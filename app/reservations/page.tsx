"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AREAS, STATUSES } from "@/lib/reservationConstants";

type Reservation = {
  id: number;
  date: string;
  time: string;
  guests: string;
  name: string;
  phone: string;
  email: string | null;
  area: string | null;
  note: string | null;
  source: "WEB" | "POS";
  status: keyof typeof STATUSES;
  tableId: number | null;
  table: { id: number; name: string; section: string } | null;
};
type TableInfo = { id: number; name: string; section: string };
type Form = {
  id?: number;
  date: string;
  time: string;
  guests: string;
  name: string;
  phone: string;
  email: string;
  area: string;
  note: string;
  tableId: string;
};

const MONTHS = ["Leden", "Únor", "Březen", "Duben", "Květen", "Červen", "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"];
const inputCls = "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900";
const ymdOf = (iso: string) => iso.slice(0, 10);
const todayYmd = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" }).format(new Date());
const czDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric" });
};

export default function ReservationsPage() {
  const today = todayYmd();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [day, setDay] = useState(today);
  const [list, setList] = useState<Reservation[]>([]);
  const [pending, setPending] = useState<Reservation[]>([]);
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await fetch(`/api/reservations?year=${year}&month=${month}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setList(data.reservations);
      setPending(data.pending);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  useEffect(() => {
    fetch("/api/tables", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((t: TableInfo[]) => setTables(t.filter((x) => x.name !== "Personál")))
      .catch(() => {});
  }, []);

  const call = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      if (!res.ok) {
        alert((await res.json().catch(() => ({}))).error || "Nepodařilo se uložit");
        return false;
      }
      await load();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const shiftMonth = (d: number) => {
    let m = month + d, y = year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    setMonth(m);
    setYear(y);
    setDay(`${y}-${String(m).padStart(2, "0")}-01`);
  };

  const openNew = () =>
    setForm({ date: day, time: "18:00", guests: "", name: "", phone: "", email: "", area: "Hlavní sál", note: "", tableId: "" });
  const openEdit = (r: Reservation) =>
    setForm({
      id: r.id, date: ymdOf(r.date), time: r.time, guests: r.guests, name: r.name, phone: r.phone,
      email: r.email ?? "", area: r.area ?? "", note: r.note ?? "", tableId: r.tableId ? String(r.tableId) : "",
    });

  const save = async () => {
    if (!form) return;
    const ok = form.id ? await call(`/api/reservations/${form.id}`, "PATCH", form) : await call("/api/reservations", "POST", form);
    if (ok) {
      const [y, m] = form.date.split("-").map(Number);
      setDay(form.date);
      if (y !== year || m !== month) { setYear(y); setMonth(m); }
      setForm(null);
    }
  };

  const byDay: Record<string, Reservation[]> = {};
  for (const r of list) (byDay[ymdOf(r.date)] ??= []).push(r);
  const dayList = (byDay[day] ?? []).filter((r) => r.status !== "CANCELLED");
  const cancelled = (byDay[day] ?? []).filter((r) => r.status === "CANCELLED");

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDow = (new Date(year, month - 1, 1).getDay() + 6) % 7;

  return (
    <main className="min-h-screen bg-slate-100 p-3 sm:p-6 select-none">
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2">
            <Link href="/" className="rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">← Zpět</Link>
            <h1 className="text-lg sm:text-xl font-black text-slate-900">📅 Rezervace</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button onClick={() => shiftMonth(-1)} className="w-8 h-8 rounded-lg bg-white font-black text-sm shadow-xs cursor-pointer">‹</button>
              <span className="px-2 font-black text-xs sm:text-sm min-w-[110px] text-center">{MONTHS[month - 1]} {year}</span>
              <button onClick={() => shiftMonth(1)} className="w-8 h-8 rounded-lg bg-white font-black text-sm shadow-xs cursor-pointer">›</button>
            </div>
            <button onClick={openNew} className="rounded-xl bg-purple-600 hover:bg-purple-700 px-4 py-2 text-sm font-bold text-white cursor-pointer">＋ Rezervace</button>
          </div>
        </header>

        {/* Nové žádosti z webu – čekají na potvrzení */}
        {pending.length > 0 && (
          <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 space-y-2">
            <h2 className="text-sm font-black text-amber-900 uppercase tracking-wider">🔔 Čeká na potvrzení ({pending.length})</h2>
            {pending.map((r) => (
              <ReservationCard key={r.id} r={r} tables={tables} busy={busy} call={call} onEdit={() => openEdit(r)} showDate onDate={() => {
                const ymd = ymdOf(r.date);
                setDay(ymd);
                setYear(Number(ymd.slice(0, 4)));
                setMonth(Number(ymd.slice(5, 7)));
              }} />
            ))}
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Kalendář */}
          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
            <div className="grid grid-cols-7 gap-1 text-center font-black text-[11px] text-slate-400 mb-2 uppercase">
              {["Po", "Út", "St", "Čt", "Pá", "So", "Ne"].map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstDow }).map((_, i) => <div key={`e${i}`} />)}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const ymd = `${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
                const rs = (byDay[ymd] ?? []).filter((r) => r.status !== "CANCELLED");
                const hasNew = rs.some((r) => r.status === "NEW");
                return (
                  <button
                    key={ymd}
                    onClick={() => setDay(ymd)}
                    className={`min-h-[64px] p-2 rounded-xl border text-left flex flex-col justify-between cursor-pointer transition ${
                      day === ymd ? "border-purple-500 bg-purple-50 ring-2 ring-purple-400" : rs.length ? "border-slate-200 bg-white hover:bg-slate-50" : "border-slate-100 bg-slate-50/40"
                    } ${ymd === today ? "font-black" : ""}`}
                  >
                    <span className="text-xs text-slate-800">{i + 1}</span>
                    {rs.length > 0 && (
                      <span className={`text-[10px] font-bold rounded px-1 ${hasNew ? "bg-amber-200 text-amber-900" : "bg-purple-100 text-purple-900"}`}>
                        {rs.length} rez.
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rezervace vybraného dne */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-lg font-black text-slate-900">{czDate(day)}</h2>
              <span className="text-xs font-bold text-slate-400">{dayList.length} rezervací</span>
            </div>
            {dayList.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Žádné rezervace</p>}
            {dayList.map((r) => (
              <ReservationCard key={r.id} r={r} tables={tables} busy={busy} call={call} onEdit={() => openEdit(r)} />
            ))}
            {cancelled.length > 0 && (
              <p className="pt-2 text-[11px] text-slate-400">Zrušené: {cancelled.map((r) => `${r.time} ${r.name}`).join(", ")}</p>
            )}
          </div>
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={() => !busy && setForm(null)}>
          <div className="w-full max-w-md max-h-[95vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-black text-slate-900">{form.id ? "Upravit rezervaci" : "Nová rezervace"}</h3>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Datum"><input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
              <Field label="Čas"><input type="time" className={inputCls} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></Field>
              <Field label="Osob"><input className={inputCls} inputMode="numeric" value={form.guests} onChange={(e) => setForm({ ...form, guests: e.target.value })} /></Field>
            </div>
            <Field label="Jméno"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Telefon"><input type="tel" className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label="E-mail"><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            </div>
            <Field label="Prostor">
              <div className="flex flex-wrap gap-1.5">
                {AREAS.map((a) => (
                  <button key={a} type="button" onClick={() => setForm({ ...form, area: a })}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${form.area === a ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200"}`}>
                    {a}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Stůl">
              <TableSelect tables={tables} value={form.tableId} onChange={(v) => setForm({ ...form, tableId: v })} />
            </Field>
            <Field label="Poznámka"><input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
            <div className="flex gap-2 pt-2">
              {form.id && (
                <button disabled={busy} onClick={async () => confirm("Smazat rezervaci úplně? (Zrušení ji nechá v historii.)") && (await call(`/api/reservations/${form.id}`, "DELETE")) && setForm(null)}
                  className="rounded-xl bg-red-50 text-red-700 px-4 py-3 text-sm font-bold cursor-pointer">Smazat</button>
              )}
              <button disabled={busy} onClick={() => setForm(null)} className="ml-auto rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold cursor-pointer">Zrušit</button>
              <button disabled={busy || !form.name || !form.phone || !form.guests} onClick={save} className="rounded-xl bg-slate-900 text-white px-5 py-3 text-sm font-bold cursor-pointer disabled:opacity-50">Uložit</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function ReservationCard({ r, tables, busy, call, onEdit, showDate, onDate }: {
  r: Reservation;
  tables: TableInfo[];
  busy: boolean;
  call: (url: string, method: string, body?: unknown) => Promise<boolean>;
  onEdit: () => void;
  showDate?: boolean;
  onDate?: () => void;
}) {
  const badge = r.status === "NEW" ? "bg-amber-200 text-amber-900" : r.status === "CONFIRMED" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
      <div className="flex items-start gap-3">
        <div className="text-center shrink-0">
          {showDate && <button onClick={onDate} className="block text-[11px] font-bold text-purple-700 underline cursor-pointer">{czDate(ymdOf(r.date))}</button>}
          <span className="text-xl font-black text-slate-900">{r.time}</span>
        </div>
        <button onClick={onEdit} className="min-w-0 flex-1 text-left cursor-pointer">
          <span className="block font-bold text-slate-900 truncate">{r.name} · {r.guests}</span>
          <span className="block text-[11px] text-slate-500">
            {r.area ?? "Prostor neurčen"}
            {r.source === "WEB" && " · z webu"}
          </span>
          {r.note && <span className="block text-[11px] text-slate-600 italic">{r.note}</span>}
        </button>
        <span className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-black uppercase ${badge}`}>{STATUSES[r.status]}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <a href={`tel:${r.phone.replace(/\s/g, "")}`} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-800">📞 {r.phone}</a>
        <div className="min-w-[130px] flex-1">
          <TableSelect tables={tables} value={r.tableId ? String(r.tableId) : ""} small onChange={(v) => call(`/api/reservations/${r.id}`, "PATCH", { tableId: v })} />
        </div>
        {r.status === "NEW" && (
          <button disabled={busy} onClick={() => call(`/api/reservations/${r.id}`, "PATCH", { status: "CONFIRMED" })}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">✓ Potvrdit</button>
        )}
        {r.status !== "CANCELLED" && (
          <button disabled={busy} onClick={() => confirm(`Zrušit rezervaci ${r.name}?`) && call(`/api/reservations/${r.id}`, "PATCH", { status: "CANCELLED" })}
            className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 cursor-pointer disabled:opacity-50">Zrušit</button>
        )}
      </div>
    </div>
  );
}

function TableSelect({ tables, value, onChange, small }: { tables: TableInfo[]; value: string; onChange: (v: string) => void; small?: boolean }) {
  const sections = [...new Set(tables.map((t) => t.section))];
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className={small ? "w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold" : inputCls}>
      <option value="">— stůl nepřiřazen —</option>
      {sections.map((s) => (
        <optgroup key={s} label={s}>
          {tables.filter((t) => t.section === s).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">{label}</span>
      {children}
    </div>
  );
}
