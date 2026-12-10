// Co patří do kuchyně. Nápoje a pochutiny se poznají podle kategorie;
// v názvu se hledají jen celá slova (aby "Rumpsteak" nezmizel kvůli slovu "rum").
const EXCLUDED_CATEGORIES = [
  "drink", "pochutin", "jiné", "jine", "ostatní", "ostatni", "pivo", "nealko", "alko",
  "víno", "vino", "káva", "kava", "čaj", "caj", "limo", "nápoj", "napoj",
];

const EXCLUDED_NAME_WORDS = new Set([
  "drink", "pivo", "radegast", "kozel", "plzeň", "pilsner", "nealko", "rum", "vodka", "fernet",
  "slivovice", "víno", "vino", "káva", "kava", "čaj", "caj", "espresso", "limo", "kofola", "cola",
  "fanta", "sprite", "tonic", "džus", "voda", "mattoni", "birell", "panák", "panak",
]);

export function isKitchenItem(item: {
  productId: number | null;
  productName: string;
  product?: { category: string } | null;
}): boolean {
  if (item.productId === null) return false; // jednorázová vlastní částka není jídlo

  const cat = (item.product?.category ?? "").toLowerCase();
  const name = item.productName.toLowerCase();
  if (cat.includes("chuťovk") || cat.includes("chutovk") || name.includes("chuťovk")) return true;

  if (EXCLUDED_CATEGORIES.some((kw) => cat.includes(kw))) return false;
  return !name.split(/[^\p{L}]+/u).some((word) => EXCLUDED_NAME_WORDS.has(word));
}
