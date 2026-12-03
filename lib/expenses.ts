// Výdaje – společné konstanty a validace
export const EXPENSE_CATEGORIES = ["Zboží", "Nápoje", "Energie", "Nájem", "Mzdy", "Opravy", "Ostatní"] as const;
export const PAYMENT_METHODS = { CASH: "Hotově", CARD: "Kartou", TRANSFER: "Převodem" } as const;
export const DOC_TYPES = { RECEIPT: "Účtenka", INVOICE: "Faktura" } as const;

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// Soubor musí být z našeho Vercel Blob úložiště (nahraný přes /api/expenses/upload)
const isBlobUrl = (v: unknown): v is string => {
  try {
    const u = new URL(String(v));
    return u.protocol === "https:" && u.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function expenseData(body: any) {
  const amount = Number(body.amount);
  const date = new Date(String(body.date) + "T12:00:00"); // poledne = žádný posun dne kvůli časovému pásmu
  if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) return { error: "Neplatná částka" } as const;
  if (isNaN(date.getTime())) return { error: "Neplatné datum" } as const;
  const category = (EXPENSE_CATEGORIES as readonly string[]).includes(body.category) ? body.category : "Ostatní";
  const fileUrl = isBlobUrl(body.fileUrl) ? body.fileUrl : null;
  return {
    data: {
      date,
      amount,
      category,
      supplier: text(body.supplier, 80),
      note: text(body.note, 300),
      paymentMethod: body.paymentMethod in PAYMENT_METHODS ? body.paymentMethod : "CASH",
      docType: body.docType in DOC_TYPES ? body.docType : null,
      fileUrl,
      fileName: fileUrl ? text(body.fileName, 120) : null,
      fileType: fileUrl ? text(body.fileType, 60) : null,
    },
  } as const;
}
