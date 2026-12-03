import type { CSSProperties } from "react";
import { getMenu, type MenuItemView, type MenuSectionView } from "@/lib/menu";
import PrintButton from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lístek – Hospoda U Šuláků" };

// Lístek pro tisk: 12 stran A5 ve stejném rozložení a s obrázky jako původní Word lístek.
// Texty a ceny jdou z pokladny; stránka = seznam sekcí (podle názvu) + obrázek na pozadí.

type Variant = "list" | "alko" | "drinky" | "flavors";
type PageDef = {
  sections?: string[]; // názvy sekcí (bez ohledu na velikost písmen)
  contact?: boolean; // stránka s adresou a otvírací dobou
  img?: { src: string; style: CSSProperties; opacity?: number };
  extraImg?: { src: string; style: CSSProperties };
  variant?: Variant;
  fontPt: number;
  gapCm: number; // mezera mezi řádky
  upper?: boolean; // názvy velkými písmeny (jídla)
  bullets?: boolean;
  subSections?: string[]; // sekce s menším nadpisem a hvězdičkou (Na grilu, salátek)
  footer?: string;
};

const PAGES: PageDef[] = [
  { sections: ["Pivní specialitky"], fontPt: 13, gapCm: 0.42, img: { src: "pivo.png", style: { left: "-0.5cm", top: "4.6cm", width: "16.8cm" } } },
  {
    sections: ["Nealko pivo", "Víno"], fontPt: 13, gapCm: 0.36,
    img: { src: "vino.png", style: { left: "3.5cm", top: "7.3cm", width: "11.8cm" } },
    extraImg: { src: "srdicka.svg", style: { left: "10.8cm", top: "5.2cm", width: "3.3cm" } },
  },
  { sections: ["Nealko"], fontPt: 13, gapCm: 0.38, img: { src: "kofola.png", style: { left: "0.4cm", top: "1.6cm", width: "13.8cm" } } },
  { sections: ["Káva a teplé nápoje"], fontPt: 12, gapCm: 0.26, img: { src: "kava.jpg", style: { left: "1.4cm", top: "4.8cm", width: "14.3cm", clipPath: "inset(0 0 6.3% 0)" } } },
  { sections: ["Alko"], variant: "alko", fontPt: 8.5, gapCm: 0.17, img: { src: "alko.jpg", style: { left: "2.6cm", top: "4.6cm", width: "12.8cm", clipPath: "inset(0 0 18.6% 0)" } } },
  { sections: ["Chuťovky k pivku"], upper: true, fontPt: 9.5, gapCm: 0.3, img: { src: "talir.jpg", style: { left: "0.9cm", top: "3.4cm", width: "13.4cm" } } },
  { contact: true, fontPt: 13, gapCm: 0.1, img: { src: "srdicka.svg", style: { left: "-1.7cm", top: "1.4cm", width: "16.6cm" } } },
  { sections: ["Míchané drinky"], variant: "drinky", fontPt: 15, gapCm: 0.15, footer: "S láskou U Šuláků", img: { src: "drink.jpg", style: { right: "1.55cm", top: "4.1cm", width: "15cm" } } },
  { sections: ["Chuťovky", "Bramborákové dobroty"], upper: true, fontPt: 9.5, gapCm: 0.3, footer: "S láskou U Šuláků", img: { src: "talir.jpg", style: { left: "0.7cm", top: "2.5cm", width: "13.4cm" } } },
  { sections: ["Jídla", "Na grilu", "Zeleninový salátek"], subSections: ["na grilu", "zeleninový salátek"], upper: true, fontPt: 9.5, gapCm: 0.16, img: { src: "talir.jpg", style: { left: "0.73cm", top: "1.7cm", width: "13.4cm" } } },
  { sections: ["Dezerty", "Něco k pivku"], upper: true, bullets: true, fontPt: 11, gapCm: 0.12, img: { src: "dezert.jpg", style: { left: "0.93cm", top: "7.6cm", width: "13.3cm" } } },
  { sections: ["Limonády"], variant: "flavors", fontPt: 12, gapCm: 0.04, footer: "S láskou U ŠULÁKŮ", img: { src: "limonada.png", style: { right: "1.55cm", top: "4.9cm", width: "11.8cm" } } },
];

const HEADING: CSSProperties = { fontFamily: "'Arial Black', 'Arial Bold', Arial, sans-serif", fontWeight: 900, textAlign: "center", fontSize: "15pt", margin: "0 0 0.25cm" };

export default async function MenuPrintPage() {
  const sections = await getMenu(true);
  const byName = new Map(sections.map((s) => [s.name.toLowerCase(), s]));
  const used = new Set<number>();

  const pages = PAGES.map((p) => {
    const secs = (p.sections ?? []).map((n) => byName.get(n.toLowerCase())).filter((s): s is MenuSectionView => !!s);
    secs.forEach((s) => used.add(s.id));
    return { def: p, secs };
  }).filter((p) => p.def.contact || p.secs.length > 0);

  // Nové sekce, které v původním lístku nejsou, dostanou vlastní stránku na konci
  for (const s of sections) if (!used.has(s.id)) pages.push({ def: { fontPt: 12, gapCm: 0.25 }, secs: [s] });

  return (
    <div className="min-h-screen bg-slate-300 print:bg-white">
      <style>{`
        @page { size: A5; margin: 0; }
        @media print { .a5-page { box-shadow: none !important; margin: 0 !important; } }
        .a5-page:last-child { break-after: auto !important; }
      `}</style>
      <PrintButton />
      <div className="flex flex-col items-center gap-6 py-6 print:block print:p-0">
        {pages.map(({ def, secs }, i) => (
          <Page key={i} def={def} secs={secs} />
        ))}
      </div>
    </div>
  );
}

function Page({ def, secs }: { def: PageDef; secs: MenuSectionView[] }) {
  return (
    <section
      className="a5-page relative overflow-hidden bg-white text-black shadow-xl"
      style={{
        width: "148mm", height: "210mm", padding: "0.5cm 1.55cm 0.5cm 1.43cm", boxSizing: "border-box",
        breakAfter: "page", fontFamily: "Calibri, Carlito, 'Segoe UI', Arial, sans-serif", fontWeight: 700, fontSize: `${def.fontPt}pt`,
        WebkitPrintColorAdjust: "exact", printColorAdjust: "exact",
      }}
    >
      {def.img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/listek/${def.img.src}`} alt="" style={{ position: "absolute", opacity: def.img.opacity ?? 0.38, pointerEvents: "none", ...def.img.style }} />
      )}
      {def.extraImg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/listek/${def.extraImg.src}`} alt="" style={{ position: "absolute", pointerEvents: "none", ...def.extraImg.style }} />
      )}
      <div className="relative flex h-full flex-col">
        {def.contact ? <Contact /> : secs.map((s, i) => <Section key={s.id} s={s} def={def} first={i === 0} />)}
        {def.footer && <p className="mt-auto pb-2 text-center" style={{ fontSize: "7pt" }}>{def.footer}</p>}
      </div>
    </section>
  );
}

const price = (p: number | null) => (p != null ? `${p},-` : "");

function Section({ s, def, first }: { s: MenuSectionView; def: PageDef; first: boolean }) {
  const gap = { paddingTop: `${def.gapCm}cm`, paddingBottom: `${def.gapCm}cm` };
  const name = (i: MenuItemView) => (def.upper ? i.name.toUpperCase() : i.name);
  // Podsekce na stejné stránce (Na grilu, salátek) mají menší nadpis
  const sub = !!def.subSections?.includes(s.name.toLowerCase());

  if (def.variant === "flavors") {
    return (
      <>
        {s.items.map((i) => {
          const [flavors, note] = (i.description ?? "").split(" – ");
          const list = flavors.split(",").map((f) => f.trim()).filter(Boolean);
          return (
            <div key={i.id} className="mb-3">
              <h2 style={{ ...HEADING, textAlign: "left", marginLeft: "1cm" }}>{i.name.toUpperCase()} {i.volume?.replace(" ", "")}:</h2>
              {(note || s.note) && <p style={{ fontSize: "7.5pt", margin: "0 0 0.3cm" }}>– {note || s.note}</p>}
              <ul style={{ marginLeft: "1.7cm" }}>
                {list.map((f, k) => (
                  <li key={k} className="flex" style={{ padding: `${def.gapCm}cm 0` }}>
                    <span>-&nbsp;&nbsp;{f.charAt(0).toUpperCase() + f.slice(1)}</span>
                    {k === list.length - 1 && <span className="ml-auto">{price(i.price)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </>
    );
  }

  if (def.variant === "drinky") {
    const common = s.items.find((i) => i.price != null)?.price ?? null;
    return (
      <>
        <h2 style={{ ...HEADING, fontSize: "15pt" }}>{s.name.toUpperCase()} - &nbsp;&nbsp;{price(common)}</h2>
        {s.items.map((i) => (
          <div key={i.id} style={gap}>
            <div className="flex items-baseline" style={{ fontFamily: HEADING.fontFamily, fontWeight: 900 }}>
              <span>•&nbsp;{i.name.toUpperCase()}</span>
              {i.price !== common && <span className="ml-auto">{price(i.price)}</span>}
            </div>
            {(i.volume || i.description) && (
              <p style={{ fontSize: "6.5pt", marginLeft: "0.8cm" }}>
                {i.volume?.replace(" ", "")}
                {i.volume && i.description ? " – " : ""}
                {i.description}
              </p>
            )}
          </div>
        ))}
      </>
    );
  }

  return (
    <>
      <h2 style={sub ? { ...HEADING, fontSize: "11pt", textAlign: "left", margin: "0.3cm 0 0" } : { ...HEADING, marginTop: first ? 0 : "0.5cm" }}>
        {s.name.toUpperCase()}
        {sub ? "" : ":"}
      </h2>
      {s.note && def.variant !== "alko" && <p style={{ fontSize: "7pt" }}>{s.note.toUpperCase()}</p>}
      {s.items.map((i) => (
        <div key={i.id} className="flex items-baseline" style={gap}>
          {def.variant === "alko" && <span style={{ width: "1.4cm", flexShrink: 0 }}>{i.volume?.replace(" l", "")}</span>}
          {def.bullets && <span style={{ width: "0.6cm", flexShrink: 0 }}>•</span>}
          <span>
            {sub ? "*" : ""}
            {name(i)}
            {i.description && <span style={{ fontSize: "0.6em" }}> {i.description}</span>}
          </span>
          {def.variant !== "alko" && i.volume && (
            <span className="ml-auto pl-2" style={{ fontSize: "0.55em", width: "1.6cm", textAlign: "left" }}>
              {i.volume.replace(" ", "")}
            </span>
          )}
          <span className={def.variant !== "alko" && i.volume ? "" : "ml-auto"} style={{ minWidth: "1.5cm", textAlign: "right", whiteSpace: "nowrap" }}>
            {price(i.price)}
          </span>
        </div>
      ))}
    </>
  );
}

function Contact() {
  const hours = [["Pondělí", "15 - 21.00"], ["Úterý", "15 - 22.00"], ["Středa", "15 - 22.00"], ["Čtvrtek", "15 - 22.00"], ["Pátek", "15 - 23.00"], ["Sobota", "15 - 23.00"], ["Neděle", "ZAVŘENO"]];
  return (
    <div className="flex flex-col" style={{ gap: "0.15cm" }}>
      <h2 style={{ ...HEADING, margin: 0 }}>HOSPODA U ŠULÁKŮ</h2>
      <p className="text-center" style={{ margin: "0.25cm 0 0" }}>PEKAŘSKÁ 349/99</p>
      <p className="text-center">747 05&nbsp;&nbsp;OPAVA 5</p>
      <p className="text-center" style={{ fontSize: "8pt", marginTop: "0.2cm" }}>ZUZANA a JIŘÍ ŠULÁKOVI</p>
      <p className="text-center" style={{ fontSize: "8pt" }}>PALACKÉHO 14&nbsp; - OPAVA</p>
      <ul style={{ marginTop: "0.6cm", lineHeight: 1.45 }}>
        <li>•&nbsp; REZERVACE NA TEL. 777 743 750</li>
        <li>•&nbsp; MOŽNOST REZERVACE SALÓNKU</li>
        <li>•&nbsp; OTVÍRACÍ DOBA&nbsp; :</li>
      </ul>
      <ul style={{ marginLeft: "1cm", lineHeight: 1.45 }}>
        {hours.map(([d, h]) => (
          <li key={d} className="flex">
            <span style={{ width: "3cm" }}>-&nbsp;&nbsp;{d}</span>
            <span>{h}</span>
          </li>
        ))}
      </ul>
      <p className="text-center" style={{ fontSize: "8pt", marginTop: "0.6cm" }}>DĚKUJEME ZA VAŠI NÁVŠTĚVU</p>
    </div>
  );
}
