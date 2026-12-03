// Vykreslení dárkové poukázky do obrázku (v prohlížeči) – podklad je návrh public/poukaz/sablona.jpg (1000×667).
// Do bílých polí se doplní částka a platnost, staré telefonní číslo se překryje novým.

const SRC_W = 1000;
const SRC_H = 667;
const SCALE = 2; // text ve dvojnásobném rozlišení kvůli tisku
const PHONE = "+420 777 743 750";
const TEXT_COLOR = "#123d24";

type Box = { x0: number; y0: number; x1: number; y1: number };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Nepodařilo se načíst návrh poukázky"));
    img.src = src;
  });
}

// Najde hranice bílého pole kolem bodu (cx, cy) v původním obrázku
function whiteBox(data: ImageData, cx: number, cy: number): Box {
  const white = (x: number, y: number) => {
    const i = (y * data.width + x) * 4;
    return data.data[i] > 225 && data.data[i + 1] > 225 && data.data[i + 2] > 225;
  };
  let x0 = cx, x1 = cx, y0 = cy, y1 = cy;
  while (x0 > 0 && white(x0 - 1, cy)) x0--;
  while (x1 < data.width - 1 && white(x1 + 1, cy)) x1++;
  while (y0 > 0 && white(cx, y0 - 1)) y0--;
  while (y1 < data.height - 1 && white(cx, y1 + 1)) y1++;
  return { x0, y0, x1, y1 };
}

const pixel = (data: ImageData, x: number, y: number) => {
  const i = (y * data.width + x) * 4;
  return `rgb(${data.data[i]},${data.data[i + 1]},${data.data[i + 2]})`;
};

// Text vycentrovaný v poli, zmenšený, aby se vešel
function fitText(ctx: CanvasRenderingContext2D, text: string, box: Box, family: string, weight: number, maxPx: number) {
  const w = (box.x1 - box.x0) * 0.88;
  let size = maxPx;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > w && size > 8) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.fillStyle = TEXT_COLOR;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2 + size * 0.04);
}

export async function renderVoucher(v: { id: number; amount: number; validUntil: string }, fontFamily: string): Promise<string> {
  await Promise.all([document.fonts.load(`700 40px ${fontFamily}`), document.fonts.load(`400 20px ${fontFamily}`)]);
  const img = await loadImage("/poukaz/sablona.jpg");

  // Původní pixely pro hledání polí a barvy pozadí
  const probe = document.createElement("canvas");
  probe.width = SRC_W;
  probe.height = SRC_H;
  const pctx = probe.getContext("2d")!;
  pctx.drawImage(img, 0, 0, SRC_W, SRC_H);
  const data = pctx.getImageData(0, 0, SRC_W, SRC_H);
  const valueBox = whiteBox(data, 240, 462);
  const dateBox = whiteBox(data, 335, 590);

  const canvas = document.createElement("canvas");
  canvas.width = SRC_W * SCALE;
  canvas.height = SRC_H * SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, SRC_W, SRC_H);

  // Částka a platnost do bílých polí
  const amount = `${v.amount.toLocaleString("cs-CZ")} Kč`;
  fitText(ctx, amount, valueBox, fontFamily, 700, 46);
  const [y, m, d] = v.validUntil.slice(0, 10).split("-").map(Number);
  fitText(ctx, `${d}. ${m}. ${y}`, dateBox, fontFamily, 700, 22);

  // Číslo poukázky drobně v rohu pole s částkou
  ctx.font = `400 10px ${fontFamily}`;
  ctx.fillStyle = "#5f7466";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`č. ${String(v.id).padStart(4, "0")}`, valueBox.x1 - 5, valueBox.y1 - 4);

  // Staré telefonní číslo překrýt barvou pozadí a napsat nové
  const grad = ctx.createLinearGradient(98, 0, 282, 0);
  grad.addColorStop(0, pixel(data, 96, 647));
  grad.addColorStop(1, pixel(data, 284, 647));
  ctx.fillStyle = grad;
  ctx.fillRect(98, 633, 186, 30);
  ctx.font = `400 17px ${fontFamily}`;
  ctx.fillStyle = "#efe6d2";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(PHONE, 108, 646);

  return canvas.toDataURL("image/jpeg", 0.93);
}
