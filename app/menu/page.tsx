"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { MenuItemView, MenuSectionView } from "@/lib/menu";

type Product = { id: number; name: string; category: string; price: number };

type ItemForm = {
  id?: number;
  sectionId: number;
  name: string;
  volume: string;
  description: string;
  price: string;
  productId: string;
  isVisible: boolean;
};

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-900";

export default function MenuPage() {
  const [sections, setSections] = useState<MenuSectionView[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<ItemForm | null>(null);
  const [sectionForm, setSectionForm] = useState<{ id?: number; name: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [mRes, pRes] = await Promise.all([
      fetch("/api/menu?all=1", { cache: "no-store" }),
      fetch("/api/products", { cache: "no-store" }),
    ]);
    if (mRes.ok) setSections(await mRes.json());
    if (pRes.ok) setProducts(await pRes.json());
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const call = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Nepodařilo se uložit");
        return false;
      }
      await load();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const openItem = (sectionId: number, item?: MenuItemView) =>
    setForm({
      id: item?.id,
      sectionId,
      name: item?.name ?? "",
      volume: item?.volume ?? "",
      description: item?.description ?? "",
      price: item?.ownPrice != null ? String(item.ownPrice) : "",
      productId: item?.productId ? String(item.productId) : "",
      isVisible: item?.isVisible ?? true,
    });

  const saveItem = async () => {
    if (!form) return;
    const ok = form.id
      ? await call(`/api/menu/items/${form.id}`, "PATCH", form)
      : await call("/api/menu/items", "POST", form);
    if (ok) setForm(null);
  };

  const saveSection = async () => {
    if (!sectionForm) return;
    const ok = sectionForm.id
      ? await call(`/api/menu/sections/${sectionForm.id}`, "PATCH", sectionForm)
      : await call("/api/menu/sections", "POST", sectionForm);
    if (ok) setSectionForm(null);
  };

  const linkedProduct = form?.productId ? products.find((p) => p.id === Number(form.productId)) : undefined;

  return (
    <main className="min-h-screen bg-slate-100 p-3 sm:p-6 select-none">
      <div className="mx-auto max-w-4xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2">
            <Link href="/" className="rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">
              ← Zpět
            </Link>
            <h1 className="text-lg sm:text-xl font-black text-slate-900">📜 Lístek</h1>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setSectionForm({ name: "", note: "" })}
              className="rounded-xl bg-white border border-slate-300 hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
            >
              ＋ Sekce
            </button>
            <a
              href="/menu/print"
              target="_blank"
              className="rounded-xl bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-bold text-white"
            >
              🖨️ Tisk lístku (A4)
            </a>
          </div>
        </header>

        <p className="text-xs text-slate-500 px-1">
          Ceny se berou z produktů v pokladně (🔗). Když změníš cenu ve Správě produktů, změní se i tady, na webu a v tisku.
          Skryté položky se na webu ani v tisku neukazují.
        </p>

        {loading && <p className="text-center text-slate-400 py-10">Načítám…</p>}

        {sections.map((s, si) => (
          <section key={s.id} className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-slate-50 px-4 py-2.5 border-b border-slate-200">
              <div className="min-w-0">
                <h2 className="font-black text-slate-900 uppercase tracking-wide text-sm">{s.name}</h2>
                {s.note && <p className="text-[11px] text-slate-500 truncate">{s.note}</p>}
              </div>
              <div className="flex shrink-0 gap-1">
                <IconBtn disabled={busy || si === 0} onClick={() => call(`/api/menu/sections/${s.id}`, "PATCH", { move: "up" })}>↑</IconBtn>
                <IconBtn disabled={busy || si === sections.length - 1} onClick={() => call(`/api/menu/sections/${s.id}`, "PATCH", { move: "down" })}>↓</IconBtn>
                <IconBtn onClick={() => setSectionForm({ id: s.id, name: s.name, note: s.note ?? "" })}>✏️</IconBtn>
                <IconBtn
                  onClick={() =>
                    confirm(`Smazat sekci „${s.name}“ i se všemi jejími položkami lístku? (Produkty v pokladně zůstanou.)`) &&
                    call(`/api/menu/sections/${s.id}`, "DELETE")
                  }
                >
                  🗑️
                </IconBtn>
              </div>
            </div>

            <ul className="divide-y divide-slate-100">
              {s.items.map((it, ii) => (
                <li key={it.id} className={`flex items-center gap-2 px-4 py-2 ${it.isVisible ? "" : "opacity-40"}`}>
                  <button onClick={() => openItem(s.id, it)} className="min-w-0 flex-1 text-left cursor-pointer">
                    <span className="block text-sm font-bold text-slate-800 truncate">
                      {it.name}
                      {it.volume && <span className="font-medium text-slate-400"> · {it.volume}</span>}
                    </span>
                    {it.description && <span className="block text-[11px] text-slate-500 truncate">{it.description}</span>}
                  </button>
                  <span className="shrink-0 text-sm font-black text-slate-900 w-20 text-right">
                    {it.price != null ? `${it.price},-` : "—"}
                    {it.productId && <span title={`Cena z produktu: ${it.productName}`}> 🔗</span>}
                  </span>
                  <div className="flex shrink-0 gap-1">
                    <IconBtn disabled={busy || ii === 0} onClick={() => call(`/api/menu/items/${it.id}`, "PATCH", { move: "up" })}>↑</IconBtn>
                    <IconBtn disabled={busy || ii === s.items.length - 1} onClick={() => call(`/api/menu/items/${it.id}`, "PATCH", { move: "down" })}>↓</IconBtn>
                    <IconBtn
                      title={it.isVisible ? "Skrýt z lístku" : "Zobrazit na lístku"}
                      onClick={() => call(`/api/menu/items/${it.id}`, "PATCH", { isVisible: !it.isVisible })}
                    >
                      {it.isVisible ? "👁️" : "🚫"}
                    </IconBtn>
                  </div>
                </li>
              ))}
            </ul>
            <button
              onClick={() => openItem(s.id)}
              className="w-full px-4 py-2 text-left text-xs font-bold text-blue-700 hover:bg-blue-50 cursor-pointer"
            >
              ＋ Přidat položku
            </button>
          </section>
        ))}
      </div>

      {/* Úprava / přidání položky */}
      {form && (
        <Modal title={form.id ? "Upravit položku" : "Nová položka"} onClose={() => setForm(null)}>
          <Field label="Název">
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Objem / gramáž">
              <input className={inputCls} placeholder="0,5 l / 150 g" value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} />
            </Field>
            <Field label="Vlastní cena (Kč)">
              <input
                className={inputCls}
                inputMode="numeric"
                disabled={!!form.productId}
                placeholder={linkedProduct ? `${linkedProduct.price} (z produktu)` : "bez ceny"}
                value={form.productId ? "" : form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, "") })}
              />
            </Field>
          </div>
          <Field label="Popis">
            <input className={inputCls} placeholder="např. složení drinku" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Cena z produktu v pokladně">
            <select className={inputCls} value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
              <option value="">— nenapojeno (vlastní cena) —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.category} · {p.name} · {p.price} Kč
                </option>
              ))}
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <input type="checkbox" checked={form.isVisible} onChange={(e) => setForm({ ...form, isVisible: e.target.checked })} />
            Zobrazit na lístku
          </label>
          <div className="flex gap-2 pt-2">
            {form.id && (
              <button
                onClick={async () => confirm("Smazat položku z lístku?") && (await call(`/api/menu/items/${form.id}`, "DELETE")) && setForm(null)}
                className="rounded-xl bg-red-50 text-red-700 px-4 py-2.5 text-sm font-bold cursor-pointer"
              >
                Smazat
              </button>
            )}
            <button onClick={() => setForm(null)} className="ml-auto rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold cursor-pointer">
              Zrušit
            </button>
            <button disabled={busy} onClick={saveItem} className="rounded-xl bg-slate-900 text-white px-5 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-50">
              Uložit
            </button>
          </div>
        </Modal>
      )}

      {/* Úprava / přidání sekce */}
      {sectionForm && (
        <Modal title={sectionForm.id ? "Upravit sekci" : "Nová sekce"} onClose={() => setSectionForm(null)}>
          <Field label="Název sekce">
            <input className={inputCls} value={sectionForm.name} onChange={(e) => setSectionForm({ ...sectionForm, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Poznámka pod nadpisem">
            <input className={inputCls} value={sectionForm.note} onChange={(e) => setSectionForm({ ...sectionForm, note: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setSectionForm(null)} className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold cursor-pointer">
              Zrušit
            </button>
            <button disabled={busy} onClick={saveSection} className="rounded-xl bg-slate-900 text-white px-5 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-50">
              Uložit
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function IconBtn(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-sm flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-default"
    />
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">{label}</span>
      {children}
    </label>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-black text-slate-900">{title}</h3>
        {children}
      </div>
    </div>
  );
}
