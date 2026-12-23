"use client";

import { use, useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { printKitchenOrderViaRawBT, printReceiptViaRawBT } from "@/lib/printReceipt";
import { isKitchenItem } from "@/lib/kitchen";




interface Product {
  id: number;
  name: string;
  price: number;
  category: string;
}

interface OrderItem {
  id: number;
  productId: number | null; // null = jednorázová vlastní částka
  productName: string;
  unitPrice: number;
  quantity: number;
  status?: string;
  note?: string | null;
  payerName?: string | null; // host u stolu (oddělený účet); null = společné
}

// Filtr hostů nad seznamem položek
const GUEST_ALL = "__all__";
const GUEST_SHARED = "__shared__";

interface Order {
  id: number;
  status: string;
  items: OrderItem[];
}

interface TableData {
  id: number;
  name: string;
  section?: string | null;
  status?: string | null;
  reservedName?: string | null;
  reservedTime?: string | null;
  orders: Order[];
}

// Kolik kusů které položky už šlo na lístku do kuchyně (pamatuje si toto zařízení)
const KITCHEN_PRINTED_KEY = "kitchen_printed";

function readKitchenPrinted(): Record<number, number> {
  try {
    return JSON.parse(localStorage.getItem(KITCHEN_PRINTED_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeKitchenPrinted(printed: Record<number, number>) {
  try {
    // Stačí posledních 500 položek, starší účty už jsou dávno zaplacené
    const recent = Object.entries(printed).sort(([a], [b]) => Number(b) - Number(a)).slice(0, 500);
    localStorage.setItem(KITCHEN_PRINTED_KEY, JSON.stringify(Object.fromEntries(recent)));
  } catch {
    // Bez localStorage se jen nepamatuje, co už se tisklo
  }
}

const CATEGORY_PRIORITY: Record<string, number> = {
  "čepované pivo": 1,
  "pivo": 1,
  "jídlo": 2,
  "kuchyně": 2,
  "nealko": 3,
  "limonády a ledové čaje": 3,
  "alkohol": 4,
  "panáky": 4,
  "víno": 5,
  "káva a teplé nápoje": 6,
  "chuťovky": 7,
  "pochutiny": 7,
  "dezerty": 8,
};






export default function TableDetailPage() {


  const params = useParams();
  const router = useRouter();
  const tableId = params.id as string;

  // Stav pro fulltextové vyhledávání (lupa)
  const [searchQuery, setSearchQuery] = useState("");

  // Vizuální zpětná vazba – ID produktu rozsvíceného na 1 sekundu
  const [highlightedProductId, setHighlightedProductId] = useState<number | null>(null);

  // Režim dělení účtu
  const [splitMode, setSplitMode] = useState(false);
  const [splitSelected, setSplitSelected] = useState<Record<number, number>>({});

  // Modály a stav platby
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  // Dárková poukázka při placení (číslo = id poukázky)
  const [voucherInput, setVoucherInput] = useState("");
  const [voucher, setVoucher] = useState<{ id: number; amount: number } | null>(null);
  const [voucherError, setVoucherError] = useState("");

  const [table, setTable] = useState<TableData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("Vše");
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]); // <- stačí mít pouze zde

  // Stavy pro Přesun stolu
  const [allTables, setAllTables] = useState<any[]>([]);

  // Stavy pro Rezervaci
  const [isReserveModalOpen, setIsReserveModalOpen] = useState(false);
  const [reserveName, setReserveName] = useState("");
  const [reserveTime, setReserveTime] = useState("");
  const [isReserving, setIsReserving] = useState(false);

  const [topProductIds, setTopProductIds] = useState<number[]>([]);

  // Vlastní (jednorázová) částka v sekci Ostatní
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customAmount, setCustomAmount] = useState("");
  const [customName, setCustomName] = useState("");
  const [isAddingCustom, setIsAddingCustom] = useState(false);

  // Oddělené účty hostů u jednoho stolu
  const [guestFilter, setGuestFilter] = useState<string>(GUEST_ALL);
  const [extraGuests, setExtraGuests] = useState<string[]>([]); // přidaní hosté zatím bez položek
  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [newGuestName, setNewGuestName] = useState("");

  // Přesun vybraných položek (jinému hostovi nebo na jiný stůl)
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [moveGuestName, setMoveGuestName] = useState("");
  const [isMoving, setIsMoving] = useState(false);

  // Lístek do kuchyně: kolik kusů už se tisklo a kolik se má vytisknout teď
  const [kitchenPrinted, setKitchenPrinted] = useState<Record<number, number>>({});
  const [isKitchenModalOpen, setIsKitchenModalOpen] = useState(false);
  const [kitchenQty, setKitchenQty] = useState<Record<number, number>>({});

  const loadData = async () => {
    try {
      const [tableRes, prodRes, paymentsRes] = await Promise.all([
        fetch(`/api/tables/${tableId}`, { cache: "no-store" }),
        fetch(`/api/products`, { cache: "no-store" }),
        fetch(`/api/payments`, { cache: "no-store" }),
      ]);

      if (tableRes.ok) setTable(await tableRes.json());
      // Tělo odpovědi jde přečíst jen jednou – uložíme si ho pro výpočet Oblíbených
      const prods: Product[] = prodRes.ok ? await prodRes.json() : [];
      if (prodRes.ok) setProducts(prods);

      // Spočítáme nejprodávanější produkty z plateb
      if (paymentsRes.ok) {
        const paymentsData = await paymentsRes.json();
        const salesCounts: Record<string, number> = {};

        if (Array.isArray(paymentsData)) {
          for (const p of paymentsData) {
            if (p.cancelledAt) continue; // stornované platby se do oblíbených nepočítají
            for (const it of p.order?.items || []) {
              salesCounts[it.productName] = (salesCounts[it.productName] || 0) + it.quantity;
            }
          }
        }

        // Seřadíme názvy podle počtu prodejů
        const sortedNames = Object.entries(salesCounts)
          .sort(([, a], [, b]) => b - a)
          .map(([name]) => name);

        // Přiřadíme odpovídající ID produktů
        if (prods.length > 0) {
          const ids = sortedNames
            .map((name) => prods.find((pr) => pr.name.toLowerCase() === name.toLowerCase())?.id)
            .filter((id): id is number => id !== undefined);

          setTopProductIds(ids);
        }
      }
    } catch (e) {
      console.error("Chyba při načítání dat:", e);
    }
  };

  // Načtení všech stolů pro výběr cíle při přesunu
  useEffect(() => {
    fetch("/api/tables", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAllTables(data.filter((t) => t.id !== Number(tableId)));
        }
      })
      .catch(() => { });
  }, [tableId]);

  const handleSaveReservation = async (isReserved: boolean) => {
    try {
      setIsReserving(true);
      const res = await fetch(`/api/tables/${tableId}/reserve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isReserved,
          customerName: reserveName,
          reservationTime: reserveTime,
        }),
      });
      if (res.ok) {
        setIsReserveModalOpen(false);
        await loadData();
      }
    } catch {
      alert("Chyba při ukládání rezervace");
    } finally {
      setIsReserving(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [tableId]);

  // Cesta zpět do správné místnosti
  const mapBackUrl = useMemo(() => {
    // Pokud je to stůl Personál nebo BAR, vracíme se na hlavní stránku
    if (
      table?.name?.toLowerCase() === "personál" ||
      table?.name?.toLowerCase() === "personal" ||
      table?.name?.toLowerCase() === "bar"
    ) {
      return "/";
    }

    if (!table?.section) return "/section/vnitrek";
    const sec = table.section.toLowerCase();
    if (sec.includes("zahrad")) return "/section/zahradka";
    if (sec.includes("salon")) return "/section/salonek";
    return "/section/vnitrek";
  }, [table]);

  const currentOrder = table?.orders?.[0] || null;
  const rawItems = currentOrder?.items || [];

  // Jídla na stole (nápoje do kuchyně nejdou)
  const foodItems = (products.length > 0 ? rawItems : []).filter((i) =>
    isKitchenItem({ ...i, product: products.find((p) => p.id === i.productId) })
  );
  const unprintedQty = (i: OrderItem) =>
    i.status === "DONE" ? 0 : Math.max(0, i.quantity - (kitchenPrinted[i.id] || 0));
  const unprintedTotal = foodItems.reduce((acc, i) => acc + unprintedQty(i), 0);
  const kitchenQtyTotal = foodItems.reduce((acc, i) => acc + (kitchenQty[i.id] || 0), 0);

  // Když se kus odebere, sníží se i počet vytištěných – znovu přidaný kus je zase nový
  useEffect(() => {
    const printed = readKitchenPrinted();
    for (const i of table?.orders?.[0]?.items || []) {
      if (printed[i.id] > i.quantity) printed[i.id] = i.quantity;
    }
    writeKitchenPrinted(printed);
    setKitchenPrinted(printed);
  }, [table]);

  const openKitchenModal = () => {
    setKitchenQty(Object.fromEntries(foodItems.map((i) => [i.id, unprintedQty(i)])));
    setIsKitchenModalOpen(true);
  };

  const handlePrintKitchen = () => {
    const chosen = foodItems.filter((i) => (kitchenQty[i.id] || 0) > 0);
    if (chosen.length === 0) return;

    // Stejné jídlo od více hostů = jeden řádek pro kuchaře
    const merged = new Map<string, { name: string; quantity: number; note?: string | null }>();
    const printed = readKitchenPrinted();
    for (const i of chosen) {
      const qty = kitchenQty[i.id];
      const key = `${i.productName}|${i.note || ""}`;
      const row = merged.get(key);
      if (row) row.quantity += qty;
      else merged.set(key, { name: i.productName, quantity: qty, note: i.note });
      printed[i.id] = Math.min(i.quantity, (printed[i.id] || 0) + qty);
    }

    printKitchenOrderViaRawBT({
      tableName: table?.name || `Stůl ${tableId}`,
      items: Array.from(merged.values()),
    });
    writeKitchenPrinted(printed);
    setKitchenPrinted(printed);
    setIsKitchenModalOpen(false);
  };

  // Hosté u stolu = jména z položek + ručně přidaní (zatím bez položek)
  const guests = useMemo(() => {
    const names = rawItems.map((i) => i.payerName).filter((n): n is string => !!n);
    return Array.from(new Set([...names, ...extraGuests]));
  }, [rawItems, extraGuests]);

  // Jméno hosta, kterému se teď píšou nové položky (null = společné)
  const activeGuestName =
    guestFilter === GUEST_ALL || guestFilter === GUEST_SHARED ? null : guestFilter;

  // Položky zobrazené v seznamu podle vybraného hosta
  const servedItems = useMemo(() => {
    if (guestFilter === GUEST_ALL) return rawItems;
    if (guestFilter === GUEST_SHARED) return rawItems.filter((i) => !i.payerName);
    return rawItems.filter((i) => i.payerName === guestFilter);
  }, [rawItems, guestFilter]);

  const tableTotalSum = rawItems.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);

  const guestTotal = (name: string | null) =>
    rawItems
      .filter((i) => (name === null ? !i.payerName : i.payerName === name))
      .reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);

  // Seřazení kategorií
  const sortedCategories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category.trim())));
    const sorted = unique.sort((a, b) => {
      const pA = CATEGORY_PRIORITY[a.toLowerCase()] ?? 99;
      const pB = CATEGORY_PRIORITY[b.toLowerCase()] ?? 99;
      return pA - pB;
    });
    return ["⭐ Oblíbené", "Vše", ...sorted];
  }, [products]);

  // Filtrované položky nabídky
  const isDrink = (cat: string) => {
    const c = (cat || "").toLowerCase();
    return (
      c.includes("piv") ||
      c.includes("nealko") ||
      c.includes("limo") ||
      c.includes("čaj") ||
      c.includes("alko") ||
      c.includes("panák") ||
      c.includes("vín") ||
      c.includes("káv") ||
      c.includes("drin")
    );
  };

  const displayedProducts = useMemo(() => {
    let list = [...products];

    // 1. Fulltextové vyhledávání přes lupu
    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase().trim();
      return list.filter((p) => p.name.toLowerCase().includes(q));
    }

    // 2. Záložka "⭐ Oblíbené" -> Nejprodávanější produkty
    if (activeCategory === "⭐ Oblíbené") {
      // A) Máme reálné prodeje z plateb -> zobrazíme přesně TOP položky v pořadí prodejnosti
      if (topProductIds.length > 0) {
        const topList = topProductIds
          .map((id) => list.find((p) => p.id === id))
          .filter((p): p is Product => p !== undefined);

        if (topList.length > 0) {
          return topList.slice(0, 15);
        }
      }

      // B) Záložní režim (priorita: čepovaná piva -> kofola -> nejoblíbenější jídla)
      const priorityWeights = (name: string, cat: string) => {
        const n = name.toLowerCase();
        const c = cat.toLowerCase();

        // 1. Nejčastější piva na čepu
        if (n.includes("radegast 10") && n.includes("hladinka")) return 1;
        if (n.includes("radegast 12") && n.includes("hladinka")) return 2;
        if (n.includes("pilsner") && n.includes("hladinka")) return 3;
        if (n.includes("radegast 10") && n.includes("malé")) return 4;
        if (n.includes("radegast 12") && n.includes("malé")) return 5;
        if (n.includes("pilsner") && n.includes("malé")) return 6;
        if (c.includes("piv")) return 10;

        // 2. Hlavní nealko
        if (n.includes("kofola 0,5")) return 11;
        if (n.includes("kofola 0,3")) return 12;
        if (c.includes("nealko")) return 15;

        // 3. Chuťovky a jídlo až na závěr
        if (c.includes("chuťovk") || c.includes("jídlo")) return 25;

        return 50;
      };

      const fallbackList = list.filter((p) => {
        const n = p.name.toLowerCase();
        const c = p.category.toLowerCase();
        return (
          c.includes("piv") ||
          n.includes("kofola") ||
          n.includes("káva") ||
          c.includes("chuťovk") ||
          c.includes("jídlo")
        );
      });

      return fallbackList.sort((a, b) => {
        const weightA = priorityWeights(a.name, a.category);
        const weightB = priorityWeights(b.name, b.category);

        if (weightA !== weightB) {
          return weightA - weightB;
        }

        return a.name.localeCompare(b.name, "cs");
      });
    }
    // 3. Konkrétní vybraná kategorie
    if (activeCategory !== "Vše") {
      list = list.filter((p) => p.category.trim() === activeCategory);
    }

    return list.sort((a, b) => {
      if (activeCategory === "Vše") {
        const pA = CATEGORY_PRIORITY[a.category.toLowerCase()] ?? 99;
        const pB = CATEGORY_PRIORITY[b.category.toLowerCase()] ?? 99;
        if (pA !== pB) return pA - pB;
      }
      const orderA = (a as any).order ?? 0;
      const orderB = (b as any).order ?? 0;
      if (orderA !== orderB) return orderA - orderB;

      return a.name.localeCompare(b.name, "cs");
    });
  }, [products, activeCategory, searchQuery]);

  // Přidání produktu
  const handleAddProductById = async (productId: number) => {
    setHighlightedProductId(productId);
    setTimeout(() => {
      setHighlightedProductId(null);
    }, 1000);

    try {
      const res = await fetch(`/api/tables/${tableId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, quantity: 1, payerName: activeGuestName }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch (e) {
      console.error("Chyba při přidávání položky:", e);
    }
  };

  // +1 kus ke konkrétní položce na účtu (zachová hosta i poznámku)
  const handleIncrementItem = async (item: OrderItem) => {
    if (item.productId !== null) {
      setHighlightedProductId(item.productId);
      setTimeout(() => setHighlightedProductId(null), 1000);
    }
    try {
      const res = await fetch(`/api/order-items/${item.id}/add`, { method: "POST" });
      if (res.ok) await loadData();
    } catch (e) {
      console.error("Chyba při přičtení položky:", e);
    }
  };

  // Přidání hosta (oddělený účet) a přepnutí na něj
  const handleAddGuest = () => {
    const name = newGuestName.trim().slice(0, 30);
    if (!name) return;
    if (!guests.includes(name)) setExtraGuests((prev) => [...prev, name]);
    setGuestFilter(name);
    setNewGuestName("");
    setIsGuestModalOpen(false);
  };

  // Přesun vybraných kusů jinému hostovi u stolu, nebo na jiný stůl
  const handleMoveItems = async (target: { tableId?: number; payerName?: string | null }) => {
    const items = Object.entries(splitSelected)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => ({ itemId: Number(id), quantity: qty }));
    if (items.length === 0 || isMoving) return;
    setIsMoving(true);
    try {
      const res = await fetch(`/api/tables/${tableId}/move-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          ...(target.tableId !== undefined
            ? { targetTableId: target.tableId }
            : { targetPayerName: target.payerName ?? null }),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Chyba při přesunu položek");
        return;
      }
      setIsMoveModalOpen(false);
      setSplitMode(false);
      setSplitSelected({});
      if (target.tableId === undefined && target.payerName) {
        if (!guests.includes(target.payerName)) setExtraGuests((prev) => [...prev, target.payerName!]);
      }
      await loadData();
    } catch {
      alert("Chyba spojení se serverem");
    } finally {
      setIsMoving(false);
    }
  };

  // Je aktivní kategorie "Ostatní"? Tam nabízíme dlaždici s vlastní částkou.
  const isOtherCategory = activeCategory.trim().toLowerCase().startsWith("ostat");

  const openCustomModal = () => {
    setCustomAmount("");
    setCustomName("");
    setIsCustomModalOpen(true);
  };

  const pressCustomDigit = (digit: string) => {
    setCustomAmount((prev) => {
      if (prev === "" && digit === "0") return prev; // žádné úvodní nuly
      return prev.length < 6 ? prev + digit : prev;
    });
  };

  const handleAddCustomAmount = async () => {
    const amount = parseInt(customAmount, 10);
    if (!amount || amount < 1 || isAddingCustom) return;
    setIsAddingCustom(true);
    try {
      const res = await fetch(`/api/tables/${tableId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customAmount: amount, customName: customName.trim(), payerName: activeGuestName }),
      });
      if (res.ok) {
        setIsCustomModalOpen(false);
        await loadData();
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || `Chyba serveru (${res.status})`);
      }
    } catch (e) {
      console.error("Chyba při přidávání vlastní částky:", e);
      alert("Chyba spojení se serverem");
    } finally {
      setIsAddingCustom(false);
    }
  };

  // Odebrání 1 kusu z účtu
  const handleRemoveSingleItem = async (itemId: number) => {
    try {
      const res = await fetch(`/api/order-items/${itemId}/remove`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: 1 }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch (e) {
      console.error("Chyba při odebírání položky:", e);
    }
  };

  // Celková hodnota stolu
  const totalAccountSum = useMemo(() => {
    return servedItems.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);
  }, [servedItems]);

  // Hodnota vybraných položek při dělení účtu
  const splitSum = useMemo(() => {
    return Object.entries(splitSelected).reduce((acc, [id, qty]) => {
      const item = servedItems.find((i) => i.id === Number(id));
      return acc + (item ? item.unitPrice * qty : 0);
    }, 0);
  }, [splitSelected, servedItems]);

  const currentPayAmount = splitMode ? splitSum : totalAccountSum;

  const handleToggleSplitSelect = (itemId: number, maxQty: number) => {
    setSplitSelected((prev) => {
      const current = prev[itemId] || 0;
      if (current >= maxQty) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      return { ...prev, [itemId]: current + 1 };
    });
  };

  const closePayModal = () => {
    setIsPayModalOpen(false);
    setVoucher(null);
    setVoucherInput("");
    setVoucherError("");
  };

  // Ověření dárkové poukázky podle čísla
  const handleCheckVoucher = async () => {
    setVoucherError("");
    const n = parseInt(voucherInput, 10);
    if (!n) return setVoucherError("Zadej číslo poukázky");
    const res = await fetch(`/api/vouchers/${n}`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setVoucher(null);
      return setVoucherError(data.error || "Poukázku se nepodařilo ověřit");
    }
    setVoucher({ id: data.id, amount: data.amount });
  };

  // Potvrzení a tisk platby
  const handleConfirmPayment = async (method: "CASH" | "CARD") => {
    if (currentPayAmount <= 0) return;
    setIsPaying(true);
    const usedVoucher = voucher ? { number: String(voucher.id).padStart(4, "0"), amount: Math.min(voucher.amount, currentPayAmount) } : undefined;

    // 1. Připravíme data pro tisk
    const itemsToPrint = splitMode
      ? servedItems
        .filter((i) => (splitSelected[i.id] || 0) > 0)
        .map((i) => ({
          name: i.productName,
          quantity: splitSelected[i.id],
          unitPrice: i.unitPrice,
        }))
      : servedItems.map((i) => ({
        name: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      }));

    // Účet hosta / společný: jméno na účtence
    const guestLabel =
      guestFilter === GUEST_ALL ? "" : guestFilter === GUEST_SHARED ? " – společné" : ` – ${guestFilter}`;

    // 2. OKAMŽITÝ TISK: Odešleme do tiskárny hned bez čekání na server!
    //    S poukázkou až po potvrzení serverem (neplatná poukázka nesmí vytisknout účtenku)
    const printNow = () =>
      printReceiptViaRawBT({
        tableName: (table?.name || `Stůl ${tableId}`) + guestLabel,
        items: itemsToPrint,
        totalAmount: currentPayAmount,
        paymentMethod: method,
        voucher: usedVoucher,
      });
    if (!usedVoucher) printNow();

    try {
      // Při vybraném hostovi se platí jen jeho položky (celé kusy)
      const splitItemsArray = splitMode
        ? Object.entries(splitSelected)
          .filter(([_, qty]) => qty > 0)
          .map(([id, qty]) => ({ itemId: Number(id), quantity: qty }))
        : servedItems.map((i) => ({ itemId: i.id, quantity: i.quantity }));

      const payload = {
        paymentMethod: method,
        ...(splitMode || guestFilter !== GUEST_ALL ? { splitItems: splitItemsArray } : {}),
        ...(voucher ? { voucherId: voucher.id } : {}),
      };

      // 3. Zápis do databáze běží souběžně
      const res = await fetch(`/api/tables/${tableId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok && usedVoucher) {
        const err = await res.json().catch(() => ({}));
        setVoucherError(err.error || "Platbu se nepodařilo uložit");
        return;
      }
      if (res.ok) {
        if (usedVoucher) printNow();
        closePayModal();
        // Celý stůl zaplacen -> zpět na mapu; jinak zůstat (další hosté / zbytek)
        const wasFullPay = currentPayAmount === tableTotalSum;
        setSplitMode(false);
        setSplitSelected({});
        if (!splitMode && guestFilter !== GUEST_ALL) {
          // Host zaplatil svůj účet – zmizí ze seznamu hostů
          setExtraGuests((prev) => prev.filter((g) => g !== guestFilter));
          setGuestFilter(GUEST_ALL);
        }

        if (wasFullPay) {
          router.push(mapBackUrl);
        } else {
          await loadData();
        }
      }
    } catch (e) {
      console.error("Chyba při platbě:", e);
    } finally {
      setIsPaying(false);
    }
  };

  useEffect(() => {
    try {
      const stored = localStorage.getItem("favorite_product_ids");
      if (stored) {
        setFavoriteIds(JSON.parse(stored));
      }
    } catch {
      // Ignorovat chybu, pokud localStorage není dostupný
    }
  }, []);

  return (
    <main className="h-screen max-h-screen bg-slate-100 p-2 sm:p-3 flex flex-col overflow-hidden select-none">
      <div className="mx-auto w-full max-w-7xl flex flex-col flex-1 min-h-0 space-y-2">
        {/* Horní lišta */}
        <header className="flex items-center justify-between gap-2 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-xs shrink-0">
          <div className="flex items-center gap-3">
            <Link
              href={mapBackUrl}
              className="rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2.5 text-sm sm:text-base font-bold text-slate-700 transition active:scale-95"
            >
              ← Zpět
            </Link>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {table?.name || `Stůl ${tableId}`}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Tlačítko Rezervace */}
            <button
              type="button"
              onClick={() => {
                setReserveName(table?.reservedName || "");
                setReserveTime(table?.reservedTime || "");
                setIsReserveModalOpen(true);
              }}
              className={`rounded-xl px-3 py-2 text-xs sm:text-sm font-black transition active:scale-95 cursor-pointer shadow-xs ${table?.status === "reserved"
                  ? "bg-amber-400 text-slate-950 hover:bg-amber-500"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
            >
              📅 {table?.status === "reserved" ? "Rezervováno" : "Rezervace"}
            </button>

            {/* Tlačítko Přesunout: zapne výběr položek, pak se vybrané přesunou */}
            <button
              type="button"
              onClick={() => {
                setSplitMode(true);
                setSplitSelected({});
              }}
              disabled={rawItems.length === 0}
              className={`rounded-xl px-3 py-2 text-xs sm:text-sm font-black transition active:scale-95 cursor-pointer shadow-xs disabled:opacity-40 ${splitMode
                ? "bg-sky-600 text-white hover:bg-sky-500"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
            >
              🔀 Přesunout
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-slate-700 bg-slate-100 px-3.5 py-2 rounded-xl border border-slate-200/60">
              Položek: {rawItems.reduce((acc, i) => acc + i.quantity, 0)}
            </span>
          </div>
        </header>

        {/* Hlavní layout: vlevo účet, vpravo nabídka */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2">
          {/* LEVÝ SLOUPEC: Účet stolu */}
          <div className="lg:col-span-5 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xs p-3 min-h-0">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2 shrink-0">
              <span className="text-xs font-black uppercase text-slate-400 tracking-wider">
                {splitMode ? "Vyber položky (klik = +1 ks)" : "Položky na účtu (klik = +1)"}
              </span>
              {splitMode && (
                <button
                  type="button"
                  onClick={() =>
                    setSplitSelected(Object.fromEntries(servedItems.map((i) => [i.id, i.quantity])))
                  }
                  className="text-xs font-black text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-md border border-amber-300 cursor-pointer"
                >
                  Vybrat vše
                </button>
              )}
            </div>

            {/* Oddělené účty hostů u stolu */}
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-1 shrink-0">
              {[
                { key: GUEST_ALL, label: "Vše", sum: tableTotalSum },
                ...(rawItems.some((i) => !i.payerName) && guests.length > 0
                  ? [{ key: GUEST_SHARED, label: "Společné", sum: guestTotal(null) }]
                  : []),
                ...guests.map((g) => ({ key: g, label: `👤 ${g}`, sum: guestTotal(g) })),
              ].map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => {
                    setGuestFilter(g.key);
                    setSplitSelected({});
                  }}
                  className={`shrink-0 rounded-xl px-3 py-2 text-xs font-black border transition active:scale-95 cursor-pointer ${guestFilter === g.key
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                >
                  {g.label}
                  {g.key !== GUEST_ALL && (
                    <span className="ml-1.5 font-bold opacity-70">{g.sum} Kč</span>
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setNewGuestName("");
                  setIsGuestModalOpen(true);
                }}
                className="shrink-0 rounded-xl px-3 py-2 text-xs font-black border border-dashed border-sky-400 bg-sky-50 text-sky-800 hover:bg-sky-100 transition active:scale-95 cursor-pointer"
              >
                ＋ Host
              </button>
            </div>
            {activeGuestName && (
              <p className="text-[11px] font-bold text-sky-700 -mt-1 mb-1.5 shrink-0">
                Nové položky se píšou na účet: {activeGuestName}
              </p>
            )}

            {/* Scrollovatelný seznam položek */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 min-h-0">
              {servedItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                  <span className="text-3xl mb-1">🧾</span>
                  <span className="text-xs font-bold">
                    {guestFilter === GUEST_ALL ? "Stůl je prázdný" : "Tento účet je zatím prázdný"}
                  </span>
                  <span className="text-[11px] text-slate-400">Vyberte položku z nabídky vpravo</span>
                </div>
              ) : (
                servedItems.map((item) => {
                  const isHighlighted = item.productId === highlightedProductId;
                  const isSplitChosen = (splitSelected[item.id] || 0) > 0;

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (splitMode) {
                          handleToggleSplitSelect(item.id, item.quantity);
                        } else if (item.productId !== null) {
                          handleIncrementItem(item);
                        }
                      }}
                      className={`p-2.5 rounded-xl border transition-all duration-300 flex items-center justify-between cursor-pointer active:scale-[0.99] ${isHighlighted
                        ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400 scale-[1.01]"
                        : isSplitChosen
                          ? "border-amber-400 bg-amber-50/80 ring-1 ring-amber-300"
                          : "border-slate-100 bg-slate-50/70 hover:bg-slate-100/90"
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {splitMode ? (
                          <span
                            className={`min-w-9 h-9 px-1.5 rounded-xl flex items-center justify-center text-sm font-black shrink-0 whitespace-nowrap ${isSplitChosen
                              ? "bg-amber-500 text-slate-950"
                              : "bg-slate-200 text-slate-500"
                              }`}
                          >
                            {splitSelected[item.id] || 0}
                            <span className="opacity-60 font-bold">/{item.quantity}</span>
                          </span>
                        ) : (
                          <span className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center text-sm font-black shrink-0 shadow-2xs">
                            {item.quantity}×
                          </span>
                        )}

                        <div className="min-w-0">
                          <span className="font-bold text-sm sm:text-base text-slate-900 block truncate">
                            {item.productName}
                          </span>
                          <span className="text-xs sm:text-sm text-slate-500 font-medium">
                            {item.unitPrice} Kč / ks
                            {guestFilter === GUEST_ALL && item.payerName && (
                              <span className="ml-1.5 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-black text-sky-800">
                                👤 {item.payerName}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-black text-sm text-slate-950 tracking-tight">
                          {item.quantity * item.unitPrice} Kč
                        </span>

                        {!splitMode && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveSingleItem(item.id);
                              }}
                              className="w-8 h-8 rounded-lg bg-slate-200/90 hover:bg-red-100 hover:text-red-700 active:scale-95 text-slate-700 font-black text-base flex items-center justify-center transition cursor-pointer"
                              title="Odebrat kus"
                            >
                              -
                            </button>
                            {item.productId !== null && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleIncrementItem(item);
                              }}
                              className="w-8 h-8 rounded-lg bg-emerald-100 hover:bg-emerald-200 active:scale-95 text-emerald-800 font-black text-base flex items-center justify-center transition cursor-pointer"
                              title="Přidat kus"
                            >
                              +
                            </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Trvale viditelný spodní panel: Rozdělit účet + Zaplatit */}
            <div className="border-t-2 border-slate-200/80 pt-3 mt-2 shrink-0 bg-white space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black text-slate-400 block uppercase tracking-wider">
                    {splitMode
                      ? "Vybráno"
                      : guestFilter === GUEST_ALL
                        ? "Celkem k úhradě"
                        : guestFilter === GUEST_SHARED
                          ? "Společný účet"
                          : `Účet: ${guestFilter}`}
                  </span>
                  <span className="text-2xl font-black text-slate-950 tracking-tight">
                    {currentPayAmount.toLocaleString("cs-CZ")} Kč
                  </span>
                </div>

                {(splitMode || guestFilter !== GUEST_ALL) && (
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 block uppercase">
                      Celý stůl
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {tableTotalSum.toLocaleString("cs-CZ")} Kč
                    </span>
                  </div>
                )}
              </div>

              {/* Velká dotyková tlačítka vedle sebe (při výběru Přesunout místo Kuchyně) */}
              <div className="grid gap-2 grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setSplitMode(!splitMode);
                    setSplitSelected({});
                  }}
                  disabled={servedItems.length === 0}
                  className={`py-3 px-3 rounded-2xl font-black text-sm flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-30 ${splitMode
                    ? "bg-amber-500 hover:bg-amber-400 text-slate-950 border-2 border-amber-600 shadow-xs"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800 border-2 border-slate-200"
                    }`}
                >
                  <span className="text-base">{splitMode ? "✕" : "✂️"}</span>
                  <span>{splitMode ? "Zrušit" : "Rozdělit"}</span>
                </button>

                {splitMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoveGuestName("");
                      setIsMoveModalOpen(true);
                    }}
                    disabled={splitSum === 0}
                    className="py-3 px-3 rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-30 disabled:bg-slate-400 text-white font-black text-sm shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>🔀</span>
                    <span>Přesunout</span>
                  </button>
                )}

                {!splitMode && (
                  <button
                    type="button"
                    onClick={openKitchenModal}
                    disabled={foodItems.length === 0}
                    className={`py-3 px-2 rounded-2xl font-black text-sm flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-30 border-2 ${unprintedTotal > 0
                      ? "bg-orange-500 hover:bg-orange-400 text-white border-orange-600 shadow-md"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200"
                      }`}
                  >
                    <span>🍳</span>
                    <span>Kuchyně{unprintedTotal > 0 && ` (${unprintedTotal})`}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsPayModalOpen(true)}
                  disabled={servedItems.length === 0 || (splitMode && splitSum === 0)}
                  className="py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:bg-slate-400 text-white font-black text-sm shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Zaplatit</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          </div>

          {/* PRAVÝ SLOUPEC: Nabídka produktů a kategorií */}
          <div className="lg:col-span-7 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xs p-3 min-h-0">

            {/* Lupa / Vyhledávací pole */}
            <div className="relative mb-2 shrink-0">
              <span className="absolute inset-y-0 left-3 flex items-center text-slate-400 text-sm pointer-events-none">
                🔍
              </span>
              <input
                type="text"
                placeholder="Hledat položku..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:bg-white transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute inset-y-0 right-2.5 flex items-center text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Kategorie */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 shrink-0 border-b border-slate-100">
              {sortedCategories.map((cat) => {
                const isActive = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => {
                      setActiveCategory(cat);
                      setSearchQuery("");
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition cursor-pointer ${isActive
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Mřížka položek nabídky */}
            {/* Mřížka tlačítek s produkty */}
            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pr-1 min-h-0 content-start">
              {isOtherCategory && !searchQuery.trim() && (
                <button
                  type="button"
                  onClick={openCustomModal}
                  className="p-3.5 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 hover:bg-amber-100 active:scale-95 text-left flex flex-col justify-between min-h-[96px] h-auto transition cursor-pointer shadow-xs"
                >
                  <span className="font-bold text-sm text-slate-900 leading-snug">
                    ✏️ Vlastní částka
                  </span>
                  <div className="flex items-center justify-between mt-2 pt-1 border-t border-amber-200">
                    <span className="text-xs text-amber-700 font-semibold">Jednorázově</span>
                    <span className="font-black text-sm text-slate-900">? Kč</span>
                  </div>
                </button>
              )}
              {displayedProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleAddProductById(p.id)}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 active:scale-95 text-left flex flex-col justify-between min-h-[96px] h-auto transition cursor-pointer shadow-xs"
                >
                  <span className="font-bold text-sm text-slate-900 leading-snug break-words">
                    {p.name}
                  </span>
                  <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-100">
                    <span className="text-xs text-slate-400 font-semibold truncate mr-2">
                      {p.category}
                    </span>
                    <span className="font-black text-sm text-slate-900 shrink-0">
                      {p.price} Kč
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Modal pro vlastní (jednorázovou) částku */}
      {isCustomModalOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center overflow-y-auto p-4"
          onClick={() => !isAddingCustom && setIsCustomModalOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-900">Vlastní částka</h3>

            <div className="rounded-2xl bg-slate-100 py-3 text-3xl font-black text-slate-900 tracking-tight">
              {customAmount ? Number(customAmount).toLocaleString("cs-CZ") : "0"} Kč
            </div>

            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Popis (nepovinné)"
              maxLength={60}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />

            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => pressCustomDigit(num)}
                  className="h-14 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-2xl font-black text-slate-900 transition cursor-pointer"
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                disabled={isAddingCustom}
                className="h-14 rounded-2xl bg-slate-50 hover:bg-slate-100 active:scale-95 text-xs font-bold text-slate-500 transition cursor-pointer"
              >
                Zrušit
              </button>
              <button
                type="button"
                onClick={() => pressCustomDigit("0")}
                className="h-14 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-2xl font-black text-slate-900 transition cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setCustomAmount((prev) => prev.slice(0, -1))}
                className="h-14 rounded-2xl bg-red-50 hover:bg-red-100 active:scale-95 text-lg font-black text-red-600 transition cursor-pointer"
              >
                ⌫
              </button>
            </div>

            <button
              type="button"
              onClick={handleAddCustomAmount}
              disabled={!customAmount || isAddingCustom}
              className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-base font-black text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isAddingCustom ? "Přidávám..." : "Přidat na stůl"}
            </button>
          </div>
        </div>
      )}

      {/* Platební modal */}
      {isPayModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <h3 className="text-lg font-black text-slate-900">Způsob platby</h3>
            <p className="text-2xl font-black text-emerald-700">
              {currentPayAmount.toLocaleString("cs-CZ")} Kč
            </p>
            <p className="text-xs text-slate-400">
              {splitMode ? "Částečná úhrada vybraných položek" : "Celý účet stolu"}
            </p>

            {/* Dárková poukázka – odečte se z účtu, zbytek se doplatí hotově/kartou */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 text-left space-y-2">
              {voucher ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-black text-emerald-900">
                      🎁 Poukázka č. {String(voucher.id).padStart(4, "0")}: −{Math.min(voucher.amount, currentPayAmount).toLocaleString("cs-CZ")} Kč
                    </span>
                    {voucher.amount > currentPayAmount && (
                      <span className="block text-[10px] text-emerald-800">
                        Poukázka je jednorázová – zbylých {(voucher.amount - currentPayAmount).toLocaleString("cs-CZ")} Kč propadá
                      </span>
                    )}
                  </div>
                  <button onClick={() => { setVoucher(null); setVoucherInput(""); }} disabled={isPaying} className="text-xs font-bold text-red-600 cursor-pointer">
                    Odebrat
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    inputMode="numeric"
                    placeholder="🎁 Číslo poukázky"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value.replace(/\D/g, ""))}
                    className="min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                  <button onClick={handleCheckVoucher} disabled={isPaying || !voucherInput} className="rounded-xl bg-emerald-800 px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40">
                    Ověřit
                  </button>
                </div>
              )}
              {voucherError && <p className="text-xs font-bold text-red-600">{voucherError}</p>}
            </div>

            {voucher && (
              <p className="text-lg font-black text-slate-900">
                Doplatit: {Math.max(0, currentPayAmount - voucher.amount).toLocaleString("cs-CZ")} Kč
              </p>
            )}

            {voucher && voucher.amount >= currentPayAmount ? (
              <button
                disabled={isPaying}
                onClick={() => handleConfirmPayment("CASH")}
                className="w-full py-4 rounded-2xl bg-emerald-800 hover:bg-emerald-700 active:scale-95 text-white font-black text-sm shadow-xs transition cursor-pointer"
              >
                🎁 Zaplatit poukázkou
              </button>
            ) : (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                disabled={isPaying}
                onClick={() => handleConfirmPayment("CASH")}
                className="py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-black text-sm flex flex-col items-center justify-center gap-1 shadow-xs transition cursor-pointer"
              >
                <span className="text-xl">💵</span>
                <span>Hotovost</span>
              </button>

              <button
                disabled={isPaying}
                onClick={() => handleConfirmPayment("CARD")}
                className="py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-black text-sm flex flex-col items-center justify-center gap-1 shadow-xs transition cursor-pointer"
              >
                <span className="text-xl">💳</span>
                <span>Karta</span>
              </button>
            </div>
            )}

            <button
              onClick={closePayModal}
              disabled={isPaying}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition cursor-pointer"
            >
              Zrušit
            </button>
          </div>
        </div>
      )}

      {/* MODÁL PŘIDÁNÍ HOSTA (oddělený účet) */}
      {isGuestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-black text-slate-900">👤 Nový host u stolu</h3>
            <p className="mt-1 text-xs text-slate-500">
              Host bude mít vlastní účet. Položky, které teď přidáš, se zapíšou jemu.
            </p>
            <input
              autoFocus
              type="text"
              maxLength={30}
              value={newGuestName}
              onChange={(e) => setNewGuestName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddGuest()}
              placeholder="Jméno nebo popis (např. Petr, pán v modrém)"
              className="mt-4 w-full rounded-xl border border-slate-300 px-3 py-3 text-base font-bold text-slate-900 outline-none focus:border-sky-500"
            />
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleAddGuest}
                disabled={!newGuestName.trim()}
                className="w-full rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-95 py-3 text-sm font-black text-white shadow transition cursor-pointer disabled:opacity-40"
              >
                Přidat hosta
              </button>
              <button
                type="button"
                onClick={() => setIsGuestModalOpen(false)}
                className="w-full rounded-2xl bg-slate-100 hover:bg-slate-200 py-2.5 text-xs font-semibold text-slate-600 transition cursor-pointer"
              >
                Zrušit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODÁL PŘESUNU VYBRANÝCH POLOŽEK */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-black text-slate-900">🔀 Přesunout vybrané</h3>
            <p className="mt-1 text-xs text-slate-500">
              {Object.values(splitSelected).reduce((a, b) => a + b, 0)} ks za {splitSum} Kč
            </p>

            <p className="mt-4 text-[11px] font-black uppercase tracking-wider text-slate-400">
              Jinému hostovi u tohoto stolu
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={isMoving}
                onClick={() => handleMoveItems({ payerName: null })}
                className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-black text-slate-800 cursor-pointer disabled:opacity-40"
              >
                Společné
              </button>
              {guests.map((g) => (
                <button
                  key={g}
                  type="button"
                  disabled={isMoving}
                  onClick={() => handleMoveItems({ payerName: g })}
                  className="rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3 py-2 text-xs font-black text-sky-800 cursor-pointer disabled:opacity-40"
                >
                  👤 {g}
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                maxLength={30}
                value={moveGuestName}
                onChange={(e) => setMoveGuestName(e.target.value)}
                placeholder="Nový host…"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold outline-none focus:border-sky-500"
              />
              <button
                type="button"
                disabled={!moveGuestName.trim() || isMoving}
                onClick={() => handleMoveItems({ payerName: moveGuestName.trim().slice(0, 30) })}
                className="rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-40"
              >
                Přesunout
              </button>
            </div>

            <p className="mt-5 text-[11px] font-black uppercase tracking-wider text-slate-400">
              Na jiný stůl
            </p>
            <div className="mt-2 max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {allTables.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={isMoving}
                  onClick={() => handleMoveItems({ tableId: t.id })}
                  className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left font-bold text-sm text-slate-800 flex items-center justify-between transition cursor-pointer disabled:opacity-40"
                >
                  <span>{t.name}</span>
                  <span className="text-xs font-semibold opacity-70">{t.section}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsMoveModalOpen(false)}
              className="mt-5 w-full rounded-2xl bg-slate-100 hover:bg-slate-200 py-2.5 text-xs font-semibold text-slate-600 transition cursor-pointer"
            >
              {isMoving ? "Přesouvám..." : "Zrušit"}
            </button>
          </div>
        </div>
      )}

      {/* MODÁL REZERVACE */}
      {isReserveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-xl font-black text-slate-900">📅 Rezervace stolu</h3>
            <p className="mt-1 text-xs text-slate-500">
              Nastav jméno hosta a čas příchodu.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Jméno hosta</label>
                <input
                  type="text"
                  placeholder="např. Novák (4 osoby)"
                  value={reserveName}
                  onChange={(e) => setReserveName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Čas příchodu</label>
                <input
                  type="text"
                  placeholder="např. 18:00"
                  value={reserveTime}
                  onChange={(e) => setReserveTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSaveReservation(true)}
                disabled={isReserving}
                className="w-full rounded-2xl bg-amber-400 hover:bg-amber-500 active:scale-95 py-3 text-sm font-black text-slate-950 shadow transition cursor-pointer"
              >
                {isReserving ? "Ukládám..." : "Uložit rezervaci"}
              </button>

              {table?.status === "reserved" && (
                <button
                  type="button"
                  onClick={() => handleSaveReservation(false)}
                  disabled={isReserving}
                  className="w-full rounded-2xl border border-red-200 bg-red-50 hover:bg-red-100 py-2.5 text-xs font-bold text-red-600 transition cursor-pointer"
                >
                  Zrušit rezervaci stolu
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsReserveModalOpen(false)}
                className="w-full rounded-2xl bg-slate-100 hover:bg-slate-200 py-2.5 text-xs font-semibold text-slate-600 transition cursor-pointer"
              >
                Zavřít
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modál: Lístek do kuchyně */}
      {isKitchenModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3">
          <div className="w-full max-w-md max-h-[90vh] flex flex-col rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3 shrink-0">
              <h2 className="text-lg font-black text-slate-900">🍳 Lístek do kuchyně</h2>
              <button
                type="button"
                onClick={() => setIsKitchenModalOpen(false)}
                aria-label="Zavřít"
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
              {foodItems.map((i) => {
                const qty = kitchenQty[i.id] || 0;
                const setQty = (n: number) => setKitchenQty((prev) => ({ ...prev, [i.id]: n }));
                const already = kitchenPrinted[i.id] || 0;
                return (
                  <div
                    key={i.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${qty > 0 ? "border-orange-300 bg-orange-50" : "border-slate-200 bg-slate-50"}`}
                  >
                    <div className="min-w-0">
                      <span className="block font-bold text-sm text-slate-900">{i.productName}</span>
                      <span className="text-xs font-medium text-slate-500">
                        {i.status === "DONE"
                          ? "vydáno"
                          : already > 0
                            ? `vytištěno ${already} z ${i.quantity}`
                            : `na účtu ${i.quantity}×`}
                        {i.payerName && ` · 👤 ${i.payerName}`}
                        {i.note && ` · ${i.note}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="Ubrat"
                        disabled={qty === 0}
                        onClick={() => setQty(qty - 1)}
                        className="w-10 h-10 rounded-lg bg-white border border-slate-300 font-black text-lg text-slate-700 disabled:opacity-30 active:scale-95 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-7 text-center font-black text-lg text-slate-900">{qty}</span>
                      <button
                        type="button"
                        aria-label="Přidat"
                        disabled={qty >= i.quantity}
                        onClick={() => setQty(qty + 1)}
                        className="w-10 h-10 rounded-lg bg-white border border-slate-300 font-black text-lg text-slate-700 disabled:opacity-30 active:scale-95 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {unprintedTotal === 0 && (
              <p className="mt-3 text-xs font-bold text-slate-500 shrink-0">
                Všechno už bylo vytištěno. Pro nový tisk přidej počet tlačítkem +.
              </p>
            )}
            <button
              type="button"
              onClick={handlePrintKitchen}
              disabled={kitchenQtyTotal === 0}
              className="mt-3 w-full shrink-0 rounded-2xl bg-orange-500 hover:bg-orange-400 disabled:opacity-30 py-4 font-black text-white shadow-md transition active:scale-95 cursor-pointer"
            >
              🖨️ Vytisknout ({kitchenQtyTotal} ks)
            </button>
          </div>
        </div>
      )}
    </main>
  );
}