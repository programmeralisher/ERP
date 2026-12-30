/** The POS rules that need no database: stock, bills, returns, profit and file input. */
import type { Product, Sale, CostRecord } from "./pos-store";

export const round2 = (n: number) => Math.round(n * 100) / 100;
/** Quantities keep three decimals, for goods sold by weight. */
export const round3 = (n: number) => Math.round(n * 1000) / 1000;
export const rs = (n: number) => "Rs " + n.toLocaleString("en-PK", { maximumFractionDigits: 2 });

/** A positive or zero number typed by hand, or null. Commas are allowed. */
export function num(input: string): number | null {
  const t = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n <= 1e9 ? n : null;
}

/** The batch that holds stock without its own expiry date. */
export const LOOSE = "b0";

/**
 * Which batches a sale comes out of: the earliest expiry first. Anything beyond
 * what is in stock is taken from the loose batch, which may go below zero, so a
 * sale is never lost because a count was wrong.
 */
export function takeStock(product: Pick<Product, "batches">, quantity: number) {
  let left = round3(quantity);
  const takes: { b: string; q: number }[] = [];
  const order = Object.entries(product.batches)
    .filter(([, batch]) => batch.q > 0)
    .sort(([, a], [, b]) => (a.exp || "9999").localeCompare(b.exp || "9999"));
  for (const [id, batch] of order) {
    if (left <= 0) break;
    const q = round3(Math.min(batch.q, left));
    takes.push({ b: id, q });
    left = round3(left - q);
  }
  if (left > 0) {
    const loose = takes.find((t) => t.b === LOOSE);
    if (loose) loose.q = round3(loose.q + left);
    else takes.push({ b: LOOSE, q: left });
  }
  return takes;
}

export function totals(lines: { qty: number; price: number }[], discount: number, taxRate: number) {
  const sub = round2(lines.reduce((s, l) => s + round2(l.qty * l.price), 0));
  const off = round2(Math.min(Math.max(discount, 0), sub));
  const tax = round2(((sub - off) * taxRate) / 100);
  return { sub, discount: off, tax, total: round2(sub - off + tax) };
}

/** How much of each bill line has already come back. */
export function returnedQty(sale: Sale, line: number) {
  return round3(
    Object.values(sale.returns).reduce(
      (s, r) => s + r.lines.filter((l) => l.i === line).reduce((t, l) => t + l.qty, 0),
      0,
    ),
  );
}

export const returnedAmount = (sale: Sale) =>
  round2(Object.values(sale.returns).reduce((s, r) => s + r.amount, 0));

/** What a line is worth after its share of the bill's discount and tax. */
export function lineValue(sale: Sale, line: number, qty: number) {
  const l = sale.lines[line]!;
  const share = sale.sub > 0 ? sale.total / sale.sub : 0;
  return round2(qty * l.price * share);
}

/** Takes of one line in the order they return to stock. */
export function putBack(sale: Sale, line: number, quantity: number) {
  const l = sale.lines[line]!;
  // Skip what earlier returns already put back.
  let skip = round3(returnedQty(sale, line) * l.factor);
  let left = round3(quantity * l.factor);
  const back: { b: string; q: number }[] = [];
  for (const take of l.takes) {
    const free = round3(take.q - Math.min(skip, take.q));
    skip = round3(Math.max(0, skip - take.q));
    const q = round3(Math.min(free, left));
    if (q > 0) back.push({ b: take.b, q });
    left = round3(left - q);
  }
  return back;
}

/** The cost price in force at a moment, or null if none was ever entered. */
export function costAt(record: CostRecord | undefined, time: string) {
  if (!record) return null;
  const at = Date.parse(time);
  const earlier = Object.entries(record.h)
    .map(([ms, cost]) => [Number(ms), cost] as const)
    .filter(([ms]) => ms <= at)
    .sort((a, b) => b[0] - a[0]);
  return earlier[0]?.[1] ?? record.c;
}

export interface Report {
  bills: number;
  cancelled: number;
  sales: number;
  returns: number;
  discount: number;
  tax: number;
  byMethod: Record<string, number>;
  /** Sales less returns, tax and the cost of goods, for lines with a known cost. */
  profit: number;
  /** Lines left out of profit because their cost is not known. */
  uncosted: number;
  items: { id: string; name: string; qty: number; value: number }[];
}

export function report(sales: Sale[], costs: Map<string, CostRecord>): Report {
  const out: Report = {
    bills: 0,
    cancelled: 0,
    sales: 0,
    returns: 0,
    discount: 0,
    tax: 0,
    byMethod: {},
    profit: 0,
    uncosted: 0,
    items: [],
  };
  const items = new Map<string, Report["items"][number]>();
  for (const sale of sales) {
    if (sale.status === "cancelled") {
      out.cancelled++;
      continue;
    }
    out.bills++;
    out.sales = round2(out.sales + sale.total);
    out.discount = round2(out.discount + sale.discount);
    out.tax = round2(out.tax + sale.tax);
    out.returns = round2(out.returns + returnedAmount(sale));
    out.byMethod[sale.method] = round2((out.byMethod[sale.method] ?? 0) + sale.total);
    sale.lines.forEach((l, i) => {
      const qty = round3(l.qty - returnedQty(sale, i));
      if (qty <= 0) return;
      const value = lineValue(sale, i, qty);
      const item = items.get(l.id) ?? { id: l.id, name: l.name, qty: 0, value: 0 };
      item.qty = round3(item.qty + qty * l.factor);
      item.value = round2(item.value + value);
      items.set(l.id, item);
      const cost = costAt(costs.get(l.id), sale.at);
      if (cost === null) out.uncosted++;
      else {
        const beforeTax = sale.total > 0 ? value * ((sale.total - sale.tax) / sale.total) : 0;
        out.profit = round2(out.profit + beforeTax - cost * qty * l.factor);
      }
    });
  }
  out.items = [...items.values()].sort((a, b) => b.value - a.value);
  return out;
}

/** What a scanned code says. Medicine packs may carry expiry and batch too. */
export function parseCode(raw: string): { code: string; expiry: string } {
  const text = raw.trim();
  // GS1: (01) product number, (17) expiry as yymmdd.
  // Scanners put an identifier, and sometimes a separator character, in front.
  const bare = text.replace(/^\]([dCQ]\d)/, "").replace(/[()]/g, "");
  const clean = bare.charCodeAt(0) === 29 ? bare.slice(1) : bare;
  const link = /\/01\/(\d{8,14})/.exec(text);
  const gs1 = /^01(\d{14})/.exec(clean);
  const number = link?.[1] ?? gs1?.[1];
  if (!number) return { code: text, expiry: "" };
  const date = gs1 ? /^17(\d{2})(\d{2})(\d{2})/.exec(clean.slice(16)) : null;
  let expiry = "";
  if (date) {
    const [, y, m, d] = date;
    // Day 00 means the end of the month.
    const day = d === "00" ? new Date(2000 + Number(y), Number(m), 0).getDate() : Number(d);
    expiry = `20${y}-${m}-${String(day).padStart(2, "0")}`;
  }
  // A 13-digit barcode is carried with a leading zero.
  return { code: number.length === 14 ? number.replace(/^0/, "") : number, expiry };
}

/** Rows of a CSV file, or of cells pasted from a spreadsheet. */
export function parseTable(text: string): string[][] {
  const separator = text.split("\n")[0]?.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === separator) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some(Boolean));
}

const HEADINGS: Record<string, string[]> = {
  name: ["name", "product", "item", "product name", "item name"],
  barcode: ["barcode", "code", "bar code"],
  category: ["category", "group"],
  price: ["price", "sale price", "selling price", "rate"],
  cost: ["cost", "cost price", "purchase price"],
  stock: ["stock", "quantity", "qty"],
  expiry: ["expiry", "expiry date", "exp"],
  unit: ["unit"],
  packSize: ["pack size", "packsize", "per box"],
  low: ["low stock", "low", "reorder level"],
  regNo: ["reg no", "regno", "registration"],
};

export interface ImportRow {
  name: string;
  barcode: string;
  category: string;
  price: number | null;
  cost: number | null;
  stock: number;
  expiry: string;
  unit: string;
  packSize: number;
  low: number;
  regNo: string;
}

/** yyyy-mm-dd or dd/mm/yyyy, as yyyy-mm-dd; "" if it is neither. */
export function toDate(input: string) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input.trim());
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(input.trim());
  const parts = iso ? [iso[1], iso[2], iso[3]] : local ? [local[3], local[2], local[1]] : null;
  if (!parts) return "";
  const [y, m, d] = parts.map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return "";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Reads a table with a heading row. Rows that cannot be used are reported. */
export function toImportRows(table: string[][]) {
  const head = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const at = Object.fromEntries(
    Object.entries(HEADINGS).map(([key, names]) => [key, head.findIndex((h) => names.includes(h))]),
  ) as Record<keyof ImportRow, number>;
  const rows: ImportRow[] = [];
  const skipped: string[] = [];
  if (at.name < 0) return { rows, skipped: ['No "Name" column in the first row.'] };
  table.slice(1).forEach((cells, index) => {
    const get = (key: keyof ImportRow) => (at[key] >= 0 ? (cells[at[key]] ?? "") : "");
    const name = get("name");
    const bad = (["price", "cost", "stock", "packSize", "low"] as const).find(
      (key) => get(key) !== "" && num(get(key)) === null,
    );
    if (!name || bad)
      return void skipped.push(
        `Row ${index + 2}: ${!name ? "no name" : `"${get(bad!)}" is not a number`}`,
      );
    if (get("expiry") && !toDate(get("expiry")))
      return void skipped.push(`Row ${index + 2}: "${get("expiry")}" is not a date`);
    rows.push({
      name,
      barcode: get("barcode"),
      category: get("category"),
      price: get("price") === "" ? null : num(get("price")),
      cost: get("cost") === "" ? null : num(get("cost")),
      stock: num(get("stock")) ?? 0,
      expiry: toDate(get("expiry")),
      unit: get("unit") || "piece",
      packSize: num(get("packSize")) ?? 0,
      low: num(get("low")) ?? 0,
      regNo: get("regNo"),
    });
  });
  return { rows, skipped };
}

const localDate = (iso: string) => new Date(iso).toLocaleDateString("en-CA");

/** The cash that should have come into the drawer on one day (yyyy-mm-dd). */
export function cashOn(sales: Sale[], date: string) {
  let cash = 0;
  for (const s of sales) {
    const madeThen = localDate(s.at) === date;
    if (madeThen && s.method === "cash" && s.status === "done") cash += s.total;
    // What was paid at the counter stays in the drawer, even if the bill is cancelled.
    if (madeThen && s.method === "credit") cash += s.paidNow;
    // Money handed back today for an earlier day's bill.
    if (!madeThen && s.method === "cash" && s.cancel && localDate(s.cancel.at) === date)
      cash -= s.total;
    for (const r of Object.values(s.returns))
      if (r.refund === "cash" && localDate(r.at) === date) cash -= r.amount;
  }
  return round2(cash);
}
