import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";

// Jednotný PIN pro storno, souhrn a výdaje. Ověřuje se jen na serveru.
// Aplikace nemá přihlášení, proto po 5 špatných pokusech následuje 5 minut pauza.
const MAX_FAILED = 5;
const LOCK_MS = 5 * 60_000;

export type PinResult = { ok: true } | { ok: false; status: number; error: string };

function hashPin(pin: string, salt = randomBytes(16).toString("hex")): string {
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}

function equal(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function checkPin(code: unknown): Promise<PinResult> {
  const row = await prisma.appPin.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  const envPin = process.env.STORNO_PIN;
  if (!row.hash && !envPin) return { ok: false, status: 503, error: "PIN zatím není nastaven (STORNO_PIN ve Vercelu)." };

  // Pokus se započítá ještě před ověřením, ať limit neobejdou souběžné dotazy
  await prisma.appPin.updateMany({
    where: { id: 1, lastAttemptAt: { lt: new Date(Date.now() - LOCK_MS) } },
    data: { failedCount: 0 },
  });
  const counted = await prisma.appPin.updateMany({
    where: { id: 1, failedCount: { lt: MAX_FAILED } },
    data: { failedCount: { increment: 1 }, lastAttemptAt: new Date() },
  });
  if (counted.count === 0) return { ok: false, status: 429, error: "Moc špatných pokusů. Zkus to za 5 minut." };

  const pin = typeof code === "string" ? code.trim() : "";
  const valid = row.hash ? equal(hashPin(pin, row.hash.split(":")[0]), row.hash) : equal(pin, envPin!);
  if (!valid) return { ok: false, status: 403, error: "Nesprávný PIN" };

  await prisma.appPin.update({ where: { id: 1 }, data: { failedCount: 0 } });
  return { ok: true };
}

export async function changePin(current: unknown, next: unknown): Promise<PinResult> {
  if (typeof next !== "string" || !/^\d{4,8}$/.test(next)) {
    return { ok: false, status: 400, error: "Nový PIN musí mít 4 až 8 číslic" };
  }
  const checked = await checkPin(current);
  if (!checked.ok) return checked;
  await prisma.appPin.update({ where: { id: 1 }, data: { hash: hashPin(next) } });
  return { ok: true };
}
