"use client";

// Tlačítko se v tisku skryje (třída print:hidden)
export default function PrintButton() {
  return (
    <div className="print:hidden sticky top-0 z-10 flex justify-center gap-3 bg-slate-800 p-3">
      <a href="/menu" className="rounded-xl bg-slate-600 px-4 py-2 text-sm font-bold text-white">← Zpět</a>
      <button onClick={() => window.print()} className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-black text-slate-950 cursor-pointer">
        🖨️ Vytisknout
      </button>
    </div>
  );
}
