/** Receipts, WhatsApp bills and barcode labels. */
import { METHOD_LABELS, type Product, type Sale } from "./pos-store";
import { returnedAmount, round2, rs } from "./pos-logic";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Prints a page of its own from a hidden frame, which no pop-up blocker stops. */
export function printPage(body: string, css: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  frame.onload = () => {
    const view = frame.contentWindow!;
    view.onafterprint = () => frame.remove();
    view.focus();
    view.print();
  };
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font-family:system-ui,sans-serif;color:#000}${css}</style>${body}`;
  document.body.appendChild(frame);
}

export function billText(shop: string, sale: Sale) {
  const lines = sale.lines.map(
    (l) => `${l.qty} ${l.unit} ${l.name} @ ${l.price} = ${rs(round2(l.qty * l.price))}`,
  );
  return [
    shop,
    `Bill ${sale.no} · ${new Date(sale.at).toLocaleString("en-GB")}`,
    ...lines,
    ...(sale.discount ? [`Discount: ${rs(sale.discount)}`] : []),
    ...(sale.tax ? [`Tax ${sale.taxRate}%: ${rs(sale.tax)}`] : []),
    `Total: ${rs(sale.total)}`,
    `${METHOD_LABELS[sale.method]}${sale.customerName ? ` · ${sale.customerName}` : ""}`,
    ...(sale.status === "cancelled" ? ["CANCELLED"] : []),
    ...(returnedAmount(sale) ? [`Returned: ${rs(returnedAmount(sale))}`] : []),
    "Thank you",
  ].join("\n");
}

/** Sized for a receipt roll; an ordinary printer prints it narrow. */
export function printReceipt(shop: string, sale: Sale) {
  const [name, ...rest] = billText(shop, sale).split("\n");
  printPage(
    `<h1>${escape(name!)}</h1>${rest.map((l) => `<p>${escape(l)}</p>`).join("")}`,
    "@page{margin:4mm}body{width:72mm;font-size:12px}h1{font-size:15px;margin:0 0 6px;text-align:center}p{margin:2px 0}",
  );
}

// Code 128: the bar and space widths of each symbol.
const CODE128 = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 " +
  "122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 " +
  "321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 " +
  "211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 " +
  "213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 " +
  "121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 " +
  "241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 " +
  "412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 " +
  "211214 211232 2331112"
).split(" ");

/** The bars of a Code 128 (set B) barcode as SVG. */
export function barcodeSvg(code: string) {
  const values = [...code].map((c) => c.charCodeAt(0) - 32).filter((v) => v >= 0 && v < 95);
  const check = values.reduce((s, v, i) => s + v * (i + 1), 104) % 103;
  const widths = [104, ...values, check, 106].map((v) => CODE128[v]!).join("");
  let x = 10;
  let bars = "";
  [...widths].forEach((w, i) => {
    if (i % 2 === 0) bars += `<rect x="${x}" width="${w}" height="50"/>`;
    x += Number(w);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} 50" preserveAspectRatio="none">${bars}</svg>`;
}

/** Products without a barcode of their own are labelled with their ID. */
export const labelCode = (p: Product) => p.barcode || p.id.slice(0, 10).toUpperCase();

export function printLabels(products: Product[], copies: number) {
  const labels = products.flatMap((p) =>
    Array.from(
      { length: copies },
      () =>
        `<div><b>${escape(p.name)}</b>${barcodeSvg(labelCode(p))}<span>${escape(labelCode(p))}${
          p.price === null ? "" : ` · ${escape(rs(p.price))}`
        }</span></div>`,
    ),
  );
  printPage(
    labels.join(""),
    "@page{margin:6mm}body{display:flex;flex-wrap:wrap;gap:3mm;font-size:10px}div{width:50mm;height:27mm;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;break-inside:avoid}b{white-space:nowrap;max-width:100%;overflow:hidden}svg{width:46mm;height:14mm}",
  );
}
