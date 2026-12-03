import { prisma } from "@/lib/prisma";

export type MenuItemView = {
  id: number;
  name: string;
  volume: string | null;
  description: string | null;
  price: number | null; // výsledná cena: z produktu, jinak vlastní
  ownPrice: number | null;
  productId: number | null;
  productName: string | null;
  isVisible: boolean;
};
export type MenuSectionView = { id: number; name: string; note: string | null; items: MenuItemView[] };

// Lístek s cenami z pokladny. onlyVisible = pro hosty (web, tisk).
export async function getMenu(onlyVisible: boolean): Promise<MenuSectionView[]> {
  const sections = await prisma.menuSection.findMany({
    orderBy: [{ order: "asc" }, { id: "asc" }],
    include: {
      items: {
        where: onlyVisible ? { isVisible: true } : undefined,
        orderBy: [{ order: "asc" }, { id: "asc" }],
        include: { product: { select: { name: true, price: true } } },
      },
    },
  });
  return sections
    .map((s) => ({
      id: s.id,
      name: s.name,
      note: s.note,
      items: s.items.map((i) => ({
        id: i.id,
        name: i.name,
        volume: i.volume,
        description: i.description,
        price: i.product ? i.product.price : i.price,
        ownPrice: i.price,
        productId: i.productId,
        productName: i.product?.name ?? null,
        isVisible: i.isVisible,
      })),
    }))
    .filter((s) => !onlyVisible || s.items.length > 0);
}

// Text z formuláře: prázdný → null, oříznutý na max délku
export function cleanText(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, max) : null;
}

// Posun položky/sekce nahoru/dolů = výměna pořadí se sousedem (pořadí se nejdřív přečísluje)
export async function moveInList(ids: number[], id: number, dir: "up" | "down", save: (id: number, order: number) => Promise<unknown>) {
  const idx = ids.indexOf(id);
  const target = dir === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || target < 0 || target >= ids.length) return;
  [ids[idx], ids[target]] = [ids[target], ids[idx]];
  await Promise.all(ids.map((x, i) => save(x, i)));
}

// Společná validace pro vytvoření i úpravu položky lístku
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function itemData(body: any) {
  const name = cleanText(body.name, 100);
  if (!name) return null;
  const price = Number(body.price);
  const productId = Number(body.productId);
  return {
    name,
    volume: cleanText(body.volume, 20),
    description: cleanText(body.description, 200),
    price: body.price !== "" && body.price != null && Number.isInteger(price) && price >= 0 ? price : null,
    productId: Number.isInteger(productId) && productId > 0 ? productId : null,
    isVisible: body.isVisible !== false,
  };
}
