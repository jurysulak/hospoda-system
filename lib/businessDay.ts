// Obchodní den hospody: směna přes půlnoc patří ještě do dne, kdy začala.
// Tržba zaplacená před DAY_START_HOUR ráno se počítá do předchozího dne.
// Vše v pražském čase (server na Vercelu běží v UTC).

export const DAY_START_HOUR = 6;

const TZ = "Europe/Prague";
const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function pragueParts(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second };
}

const ymd = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

// Obchodní den ("YYYY-MM-DD"), do kterého patří daný okamžik
export function businessDate(at: Date): string {
  const p = pragueParts(at);
  return p.h < DAY_START_HOUR ? ymd(p.y, p.m, p.d - 1) : ymd(p.y, p.m, p.d);
}

export const businessToday = () => businessDate(new Date());

// Okamžik (UTC), kdy v Praze nastane dané datum a hodina
function pragueTime(dateYmd: string, hour: number): Date {
  const [y, m, d] = dateYmd.split("-").map(Number);
  const wanted = Date.UTC(y, m - 1, d, hour);
  let t = wanted;
  for (let i = 0; i < 2; i++) {
    const p = pragueParts(new Date(t));
    t += wanted - Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
  }
  return new Date(t);
}

// Rozsah obchodního dne pro dotaz do databáze: { gte, lt }
export function businessDayRange(dateYmd: string) {
  const [y, m, d] = dateYmd.split("-").map(Number);
  return { gte: pragueTime(dateYmd, DAY_START_HOUR), lt: pragueTime(ymd(y, m, d + 1), DAY_START_HOUR) };
}

// Rozsah obchodních dnů celého měsíce (month 1–12): { gte, lt }
export function businessMonthRange(year: number, month: number) {
  return { gte: pragueTime(ymd(year, month, 1), DAY_START_HOUR), lt: pragueTime(ymd(year, month + 1, 1), DAY_START_HOUR) };
}

// Čas "HH:MM" v Praze
export const pragueClock = (at: Date) =>
  at.toLocaleTimeString("cs-CZ", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
