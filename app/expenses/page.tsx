"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import PinGate from "@/app/components/PinGate";
import { DOC_TYPES, EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/lib/expenses";

type Expense = {
  id: number;
  date: string;
  amount: number;
  category: string;
  supplier: string | null;
  note: string | null;
  paymentMethod: keyof typeof PAYMENT_METHODS;
  docType: keyof typeof DOC_TYPES | null;
  fileName: string | null;
  fileType: string | null;
  hasFile: boolean;
};
type MonthData = { total: number; byCategory: Record<string, number>; expenses: Expense[] };

type Form = {
  id?: number;
  date: string;
  amount: string;
  category: string;
  supplier: string;
  note: string;
  paymentMethod: string;
  docType: string;
  hadFile: boolean;
  removeFile: boolean;
  file: File | null;
};

const MONTHS = ["Leden", "Únor", "Březen", "Duben", "Květen", "Červen", "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"];
const inputCls = "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900";
const kc = (n: number) => `${n.toLocaleString("cs-CZ")} Kč`;
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Fotky z mobilu zmenšíme (max 2000 px, JPEG) – šetří místo i čas nahrávání. PDF a HEIC se nechají být.
async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1_000_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export default function ExpensesPage() {
  return (
    <PinGate title="Výdaje">
      <Expenses />
    </PinGate>
  );
}

function Expenses() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState<MonthData | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch(`/api/expenses?year=${year}&month=${month}`, { cache: "no-store" });
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  // Náhled vybrané fotky
  useEffect(() => {
    if (!form?.file || !form.file.type.startsWith("image/")) return setPreview(null);
    const url = URL.createObjectURL(form.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [form?.file]);

  const shiftMonth = (d: number) => {
    const m = month + d;
    if (m < 1) { setMonth(12); setYear(year - 1); }
    else if (m > 12) { setMonth(1); setYear(year + 1); }
    else setMonth(m);
  };

  const openNew = () =>
    setForm({ date: todayStr(), amount: "", category: "Zboží", supplier: "", note: "", paymentMethod: "CASH", docType: "RECEIPT", hadFile: false, removeFile: false, file: null });

  const openEdit = (e: Expense) =>
    setForm({
      id: e.id,
      date: e.date.slice(0, 10),
      amount: String(e.amount),
      category: e.category,
      supplier: e.supplier ?? "",
      note: e.note ?? "",
      paymentMethod: e.paymentMethod,
      docType: e.docType ?? "",
      hadFile: e.hasFile,
      removeFile: false,
      file: null,
    });

  const save = async () => {
    if (!form) return;
    try {
      let fileFields: Record<string, unknown> = { keepFile: !!form.id && !form.file && !form.removeFile };
      if (form.file) {
        setSaving("Nahrávám doklad…");
        const file = await shrinkImage(form.file);
        const safeName = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_");
        const blob = await upload(`vydaje/${form.date.slice(0, 7)}/${safeName}`, file, {
          access: "private",
          handleUploadUrl: "/api/expenses/upload",
          contentType: file.type || undefined,
        });
        fileFields = { fileUrl: blob.url, fileName: file.name, fileType: file.type };
      }
      setSaving("Ukládám…");
      const body = {
        date: form.date, amount: form.amount, category: form.category, supplier: form.supplier,
        note: form.note, paymentMethod: form.paymentMethod, docType: form.docType, ...fileFields,
      };
      const res = await fetch(form.id ? `/api/expenses/${form.id}` : "/api/expenses", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Nepodařilo se uložit");
      setForm(null);
      // Přepnout na měsíc uloženého výdaje, ať je hned vidět
      const [y, m] = form.date.split("-").map(Number);
      if (y !== year || m !== month) { setYear(y); setMonth(m); } else await load();
    } catch (e) {
      alert((e as Error).message || "Chyba při ukládání");
    } finally {
      setSaving("");
    }
  };

  const remove = async () => {
    if (!form?.id || !confirm("Smazat výdaj i s nahraným dokladem? Nejde to vrátit.")) return;
    setSaving("Mažu…");
    await fetch(`/api/expenses/${form.id}`, { method: "DELETE" });
    setSaving("");
    setForm(null);
    await load();
  };

  const cats = data ? Object.entries(data.byCategory).sort((a, b) => b[1] - a[1]) : [];

  return (
    <main className="min-h-screen bg-slate-100 p-3 sm:p-6 select-none">
      <div className="mx-auto max-w-4xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2">
            <Link href="/" className="rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">← Zpět</Link>
            <h1 className="text-lg sm:text-xl font-black text-slate-900">🧾 Výdaje</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button onClick={() => shiftMonth(-1)} className="w-8 h-8 rounded-lg bg-white font-black text-sm shadow-xs cursor-pointer">‹</button>
              <span className="px-2 font-black text-xs sm:text-sm min-w-[110px] text-center">{MONTHS[month - 1]} {year}</span>
              <button onClick={() => shiftMonth(1)} className="w-8 h-8 rounded-lg bg-white font-black text-sm shadow-xs cursor-pointer">›</button>
            </div>
            <button onClick={openNew} className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white cursor-pointer">＋ Výdaj</button>
          </div>
        </header>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 shadow-xs">
          <span className="text-xs font-black text-rose-800 uppercase tracking-wider block">Výdaje za měsíc</span>
          <span className="text-3xl font-black text-rose-950 mt-1 block">{kc(data?.total ?? 0)}</span>
          {cats.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {cats.map(([c, sum]) => (
                <span key={c} className="rounded-lg bg-white border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-900">
                  {c}: {kc(sum)}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs divide-y divide-slate-100">
          {!data && <p className="p-6 text-center text-slate-400">Načítám…</p>}
          {data && data.expenses.length === 0 && <p className="p-6 text-center text-slate-400 text-sm">Tento měsíc zatím žádné výdaje.</p>}
          {data?.expenses.map((e) => (
            <div key={e.id} className="flex items-center gap-3 px-4 py-3">
              <button onClick={() => openEdit(e)} className="min-w-0 flex-1 text-left cursor-pointer">
                <span className="block text-sm font-bold text-slate-900 truncate">
                  {e.supplier || e.category}
                  {e.supplier && <span className="font-medium text-slate-400"> · {e.category}</span>}
                </span>
                <span className="block text-[11px] text-slate-500">
                  {new Date(e.date).toLocaleDateString("cs-CZ")} · {PAYMENT_METHODS[e.paymentMethod] ?? e.paymentMethod}
                  {e.docType && ` · ${DOC_TYPES[e.docType]}`}
                  {e.note && ` · ${e.note}`}
                </span>
              </button>
              {e.hasFile && (
                <a href={`/api/expenses/${e.id}/file`} target="_blank" title="Zobrazit doklad" className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm hover:bg-slate-100">
                  📎
                </a>
              )}
              <span className="shrink-0 w-24 text-right text-sm font-black text-slate-900">{kc(e.amount)}</span>
            </div>
          ))}
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={() => !saving && setForm(null)}>
          <div className="w-full max-w-md max-h-[95vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-black text-slate-900">{form.id ? "Upravit výdaj" : "Nový výdaj"}</h3>

            {/* Doklad: na mobilu nabídne fotoaparát nebo soubor */}
            <label className="block rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-3 text-center cursor-pointer hover:bg-slate-100">
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null, removeFile: false })}
              />
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Náhled dokladu" className="mx-auto max-h-48 rounded-lg" />
              ) : form.file ? (
                <span className="text-sm font-bold text-slate-700">📄 {form.file.name}</span>
              ) : form.hadFile && !form.removeFile ? (
                <span className="text-sm font-bold text-slate-700">📎 Doklad nahraný – klepni pro výměnu</span>
              ) : (
                <span className="text-sm font-bold text-slate-600">📷 Vyfotit nebo nahrát účtenku / fakturu</span>
              )}
            </label>
            {form.id && form.hadFile && !form.file && !form.removeFile && (
              <div className="flex gap-2 text-xs">
                <a href={`/api/expenses/${form.id}/file`} target="_blank" className="font-bold text-blue-700">Zobrazit doklad</a>
                <button onClick={() => setForm({ ...form, removeFile: true })} className="font-bold text-red-600 cursor-pointer">Odebrat doklad</button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Datum">
                <input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </Field>
              <Field label="Částka (Kč)">
                <input inputMode="numeric" className={inputCls} placeholder="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} />
              </Field>
            </div>

            <Field label="Kategorie">
              <div className="flex flex-wrap gap-1.5">
                {EXPENSE_CATEGORIES.map((c) => (
                  <Chip key={c} active={form.category === c} onClick={() => setForm({ ...form, category: c })}>{c}</Chip>
                ))}
              </div>
            </Field>

            <Field label="Dodavatel">
              <input className={inputCls} placeholder="např. Makro, ČEZ" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Zaplaceno">
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                    <Chip key={k} active={form.paymentMethod === k} onClick={() => setForm({ ...form, paymentMethod: k })}>{v}</Chip>
                  ))}
                </div>
              </Field>
              <Field label="Doklad">
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(DOC_TYPES).map(([k, v]) => (
                    <Chip key={k} active={form.docType === k} onClick={() => setForm({ ...form, docType: form.docType === k ? "" : k })}>{v}</Chip>
                  ))}
                </div>
              </Field>
            </div>

            <Field label="Poznámka">
              <input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </Field>

            <div className="flex gap-2 pt-2">
              {form.id && (
                <button disabled={!!saving} onClick={remove} className="rounded-xl bg-red-50 text-red-700 px-4 py-3 text-sm font-bold cursor-pointer">Smazat</button>
              )}
              <button disabled={!!saving} onClick={() => setForm(null)} className="ml-auto rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold cursor-pointer">Zrušit</button>
              <button
                disabled={!!saving || !form.amount}
                onClick={save}
                className="rounded-xl bg-slate-900 text-white px-5 py-3 text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {saving || "Uložit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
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

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${active ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200"}`}
    >
      {children}
    </button>
  );
}
