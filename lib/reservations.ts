import { prisma } from "@/lib/prisma";

import { AREAS, STATUSES } from "@/lib/reservationConstants";
export { AREAS, STATUSES };

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// Dnešní den v Praze jako "YYYY-MM-DD" (server běží v UTC)
export function pragueToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" }).format(new Date());
}

// Rezervace se ukládá na poledne UTC daného dne → den se nikdy neposune kvůli časovému pásmu
export const dayDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
export const dayRange = (ymd: string) => ({ gte: new Date(`${ymd}T00:00:00Z`), lte: new Date(`${ymd}T23:59:59Z`) });

// Validace údajů rezervace (web i obsluha)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function reservationData(body: any) {
  const ymd = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
  const time = typeof body.time === "string" && /^\d{1,2}:\d{2}$/.test(body.time.trim()) ? body.time.trim().padStart(5, "0") : null;
  const name = text(body.name, 60);
  const phone = text(body.phone, 30);
  const guests = text(String(body.guests ?? ""), 30);
  if (!ymd || isNaN(dayDate(ymd).getTime())) return { error: "Neplatné datum" } as const;
  if (!time) return { error: "Neplatný čas" } as const;
  if (!name) return { error: "Chybí jméno" } as const;
  if (!phone || !/^[+\d][\d\s/-]{5,}$/.test(phone)) return { error: "Neplatný telefon" } as const;
  if (!guests) return { error: "Chybí počet osob" } as const;
  const email = text(body.email, 100);
  return {
    ymd,
    data: {
      date: dayDate(ymd),
      time,
      guests,
      name,
      phone,
      email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null,
      area: (AREAS as readonly string[]).includes(body.area) ? body.area : null,
      note: text(body.note, 500),
    },
  } as const;
}

const pax = (guests: string) => {
  const n = parseInt(guests, 10);
  return Number.isFinite(n) ? n : null;
};

// Propíše dnešní potvrzené rezervace s přiřazeným stolem na stoly (jen jednou na rezervaci).
// Volá se při načtení mapy stolů – nepotřebuje cron.
export async function applyTodayReservations() {
  const due = await prisma.reservation.findMany({
    where: { status: "CONFIRMED", tableId: { not: null }, appliedAt: null, date: dayRange(pragueToday()) },
    orderBy: { time: "asc" },
    include: { table: true },
  });
  for (const r of due) {
    if (!r.table || r.table.deletedAt) continue;
    // Obsazený stůl nechá obsazený, jen doplní jméno a čas rezervace
    await prisma.table.update({
      where: { id: r.table.id },
      data: {
        status: r.table.status === "occupied" ? "occupied" : "reserved",
        reservedName: r.name,
        reservedTime: r.time,
        reservedPax: pax(r.guests),
      },
    });
    await prisma.reservation.update({ where: { id: r.id }, data: { appliedAt: new Date() } });
  }
}

// Když se dnešní propsaná rezervace zruší nebo přesune, uvolní stůl (pokud na něm pořád je)
export async function releaseTable(r: { tableId: number | null; name: string; appliedAt: Date | null }) {
  if (!r.tableId || !r.appliedAt) return;
  const t = await prisma.table.findUnique({ where: { id: r.tableId } });
  if (!t || t.reservedName !== r.name) return;
  await prisma.table.update({
    where: { id: t.id },
    data: { status: t.status === "reserved" ? "open" : t.status, reservedName: null, reservedTime: null, reservedPax: null },
  });
}
