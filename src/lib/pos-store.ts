/**
 * POS records and the writes that change them. Everything goes through batches, so
 * it works offline, and stock moves by amounts ("minus 2"), so two devices selling
 * at once do not overwrite each other.
 */
import * as React from "react";
import {
  collection,
  doc,
  increment,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from "firebase/firestore";
import { addAudit, commit, type Actor } from "./audit";
import { deviceId } from "./devices";
import { db } from "./firebase";
import {
  LOOSE,
  lineValue,
  putBack,
  round2,
  round3,
  rs,
  takeStock,
  totals,
  type ImportRow,
} from "./pos-logic";
import { uid } from "./store";
import { useSynced } from "./synced";

/** The fields the first version of the inventory had. */
export interface InventoryItem {
  id: string;
  name: string;
  regNo: string;
  expiry: string; // yyyy-mm-dd or ""
  category: string;
  price: number | null;
  addedAt: string;
}

export interface Batch {
  q: number;
  exp: string; // yyyy-mm-dd or ""
}

export interface Product extends InventoryItem {
  barcode: string;
  /** What one of it is called: piece, strip, kg. */
  unit: string;
  packName: string;
  /** Units in a pack; 0 if it is not sold by the pack. */
  packSize: number;
  packPrice: number | null;
  /** Warn when stock falls to this; 0 for no warning. */
  low: number;
  batches: Record<string, Batch>;
  stock: number;
}

export type Method = "cash" | "card" | "wallet" | "credit";
export const METHOD_LABELS: Record<Method, string> = {
  cash: "Cash",
  card: "Card",
  wallet: "Mobile wallet",
  credit: "Credit",
};

export interface SaleLine {
  id: string;
  name: string;
  unit: string;
  /** Base units in one of `unit`. */
  factor: number;
  qty: number;
  price: number;
  /** The batches the stock came from. */
  takes: { b: string; q: number }[];
}

export interface SaleReturn {
  at: string;
  by: string;
  reason: string;
  lines: { i: number; qty: number }[];
  amount: number;
  refund: "cash" | "credit";
}

export interface Sale {
  id: string;
  no: string;
  at: string;
  uid: string;
  by: string;
  lines: SaleLine[];
  sub: number;
  discount: number;
  taxRate: number;
  tax: number;
  total: number;
  method: Method;
  /** Credit sales: what was paid at the counter. */
  paidNow: number;
  customerId: string;
  customerName: string;
  status: "done" | "cancelled";
  cancel?: { at: string; by: string; reason: string };
  returns: Record<string, SaleReturn>;
}

export interface CostRecord {
  id: string;
  /** Current cost of one unit. */
  c: number;
  /** Every cost entered, by time, so old profit stays right. */
  h: Record<string, number>;
}

export interface SupplierEntry {
  id: string;
  type: "bill" | "payment";
  amount: number;
  date: string;
  note: string;
  by: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  entries: SupplierEntry[];
}

export const owedTo = (s: Supplier) =>
  round2(s.entries.reduce((t, e) => t + (e.type === "bill" ? e.amount : -e.amount), 0));

export interface Purchase {
  id: string;
  supplierName: string;
  lines: { id: string; name: string; qty: number; cost: number; exp: string }[];
  total: number;
  paid: number;
  at: string;
  by: string;
}

export interface Closing {
  id: string;
  date: string;
  opening: number;
  expected: number;
  counted: number;
  difference: number;
  at: string;
  by: string;
}

export function fmtExpiry(iso: string) {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/** "expired" | "soon" (within 30 days) | "ok" | "none" */
export function expiryStatus(iso: string): "expired" | "soon" | "ok" | "none" {
  if (!iso) return "none";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.floor((new Date(iso + "T00:00:00").getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return "expired";
  if (days <= 30) return "soon";
  return "ok";
}

/** The earliest expiry among what is still in stock. */
export function nextExpiry(p: Product) {
  const dates = Object.values(p.batches)
    .filter((b) => b.q > 0 && b.exp)
    .map((b) => b.exp);
  // Items from before stock was counted only have the one date.
  if (!dates.length && !Object.keys(p.batches).length) return p.expiry;
  return dates.sort()[0] ?? "";
}

const text = (v: unknown) => (typeof v === "string" ? v : "");
const amount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const optional = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const map = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, DocumentData>) : {});

const toProduct = (d: QueryDocumentSnapshot): Product | null => {
  const data = d.data();
  if (data["deletedAt"]) return null;
  const batches = Object.fromEntries(
    Object.entries(map(data["batches"])).map(([id, b]) => [
      id,
      { q: amount(b?.["q"]), exp: text(b?.["exp"]) },
    ]),
  );
  return {
    id: d.id,
    name: text(data["name"]),
    regNo: text(data["regNo"]),
    expiry: text(data["expiry"]),
    category: text(data["category"]),
    price: optional(data["price"]),
    addedAt: text(data["addedAt"]),
    barcode: text(data["barcode"]),
    unit: text(data["unit"]) || "piece",
    packName: text(data["packName"]) || "box",
    packSize: amount(data["packSize"]),
    packPrice: optional(data["packPrice"]),
    low: amount(data["low"]),
    batches,
    stock: round3(Object.values(batches).reduce((s, b) => s + b.q, 0)),
  };
};

const toSale = (d: QueryDocumentSnapshot): Sale => {
  const data = d.data();
  return {
    id: d.id,
    no: text(data["no"]),
    at: text(data["at"]),
    uid: text(data["uid"]),
    by: text(data["by"]),
    lines: (Array.isArray(data["lines"]) ? data["lines"] : []).map((l: DocumentData) => ({
      id: text(l["id"]),
      name: text(l["name"]),
      unit: text(l["unit"]),
      factor: amount(l["factor"]) || 1,
      qty: amount(l["qty"]),
      price: amount(l["price"]),
      takes: Array.isArray(l["takes"]) ? l["takes"] : [],
    })),
    sub: amount(data["sub"]),
    discount: amount(data["discount"]),
    taxRate: amount(data["taxRate"]),
    tax: amount(data["tax"]),
    total: amount(data["total"]),
    method: (data["method"] as Method) ?? "cash",
    paidNow: amount(data["paidNow"]),
    customerId: text(data["customerId"]),
    customerName: text(data["customerName"]),
    status: data["status"] === "cancelled" ? "cancelled" : "done",
    ...(data["cancel"] ? { cancel: data["cancel"] as NonNullable<Sale["cancel"]> } : {}),
    returns: map(data["returns"]) as unknown as Record<string, SaleReturn>,
  };
};

const toCost = (d: QueryDocumentSnapshot): CostRecord => ({
  id: d.id,
  c: amount(d.data()["c"]),
  h: map(d.data()["h"]) as unknown as Record<string, number>,
});

const toSupplier = (d: QueryDocumentSnapshot): Supplier => ({
  id: d.id,
  name: text(d.data()["name"]),
  phone: text(d.data()["phone"]),
  entries: Object.entries(map(d.data()["entries"])).map(([id, e]) => ({
    id,
    type: e["type"] === "payment" ? "payment" : "bill",
    amount: amount(e["amount"]),
    date: text(e["date"]),
    note: text(e["note"]),
    by: text(e["by"]),
  })),
});

const newestFirst = <T extends { at: string }>(list: T[]) =>
  [...list].sort((a, b) => b.at.localeCompare(a.at));

/** How far back bills and stock receipts are kept on a new device. */
export const HISTORY_DAYS = 90;

const recent = (path: string) =>
  query(
    collection(db, path),
    where("at", ">=", new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString()),
  );

export function useProducts(actor: Actor) {
  const synced = useSynced(`shops/${actor.shopId}/inventory`, actor.uid, toProduct, {
    field: "syncedAt",
  });
  const products = React.useMemo(
    () => [...synced.items].sort((a, b) => a.name.localeCompare(b.name)),
    [synced.items],
  );
  return { products, ready: synced.ready };
}

export function useSales(actor: Actor) {
  const path = `shops/${actor.shopId}/sales`;
  const synced = useSynced(path, actor.uid, toSale, {
    field: "syncedAt",
    base: recent(path),
    refresh: false,
  });
  const sales = React.useMemo(() => newestFirst(synced.items), [synced.items]);
  return { sales, ready: synced.ready };
}

export function useCosts(actor: Actor, enabled: boolean) {
  const synced = useSynced(`shops/${actor.shopId}/costs`, actor.uid, toCost, {
    field: "syncedAt",
    enabled,
  });
  return React.useMemo(() => new Map(synced.items.map((c) => [c.id, c])), [synced.items]);
}

export function useSuppliers(actor: Actor, enabled: boolean) {
  const synced = useSynced(`shops/${actor.shopId}/suppliers`, actor.uid, toSupplier, {
    field: "syncedAt",
    enabled,
  });
  return React.useMemo(
    () => [...synced.items].sort((a, b) => a.name.localeCompare(b.name)),
    [synced.items],
  );
}

export function usePurchases(actor: Actor, enabled: boolean) {
  const path = `shops/${actor.shopId}/purchases`;
  const synced = useSynced(
    path,
    actor.uid,
    (d) => ({ id: d.id, ...(d.data() as Omit<Purchase, "id">) }),
    { field: "syncedAt", base: recent(path), refresh: false, enabled },
  );
  return React.useMemo(() => newestFirst(synced.items), [synced.items]);
}

export function useClosings(actor: Actor) {
  const path = `shops/${actor.shopId}/closings`;
  const synced = useSynced(
    path,
    actor.uid,
    (d) => ({ id: d.id, ...(d.data() as Omit<Closing, "id">) }),
    { field: "syncedAt", base: recent(path), refresh: false },
  );
  return React.useMemo(() => newestFirst(synced.items), [synced.items]);
}

const ref = (actor: Actor, name: string, id: string) => doc(db, "shops", actor.shopId, name, id);
const stamp = () => ({ syncedAt: serverTimestamp() });

/** Moves stock by the given amounts, one write per product. */
function moveStock(batch: WriteBatch, actor: Actor, moves: Map<string, Map<string, number>>) {
  for (const [productId, batches] of moves) {
    const patch: DocumentData = stamp();
    for (const [batchId, q] of batches) patch[`batches.${batchId}.q`] = increment(round3(q));
    batch.update(ref(actor, "inventory", productId), patch);
  }
}

function addMove(moves: Map<string, Map<string, number>>, product: string, b: string, q: number) {
  const batches = moves.get(product) ?? new Map<string, number>();
  batches.set(b, (batches.get(b) ?? 0) + q);
  moves.set(product, batches);
}

export interface ProductInput {
  name: string;
  barcode: string;
  category: string;
  regNo: string;
  unit: string;
  packName: string;
  packSize: number;
  packPrice: number | null;
  price: number | null;
  low: number;
  expiry: string;
}

function setCost(batch: WriteBatch, actor: Actor, productId: string, cost: number) {
  batch.set(
    ref(actor, "costs", productId),
    { c: cost, h: { [String(Date.now())]: cost }, ...stamp() },
    { merge: true },
  );
}

/** A new product may come with stock already on the shelf. */
export function addProduct(
  actor: Actor,
  input: ProductInput,
  openingStock: number,
  cost: number | null,
) {
  const id = uid();
  const batch = writeBatch(db);
  batch.set(ref(actor, "inventory", id), {
    ...input,
    batches:
      openingStock > 0
        ? { [input.expiry ? `o${id}` : LOOSE]: { q: openingStock, exp: input.expiry } }
        : {},
    addedAt: new Date().toISOString(),
    ...stamp(),
  });
  if (cost !== null) setCost(batch, actor, id, cost);
  addAudit(batch, actor, "POS", "created", `Product "${input.name}", stock ${openingStock}`);
  commit(batch);
  return id;
}

/** Only what changed is sent, so the rules can tell what was touched. */
export function editProduct(
  actor: Actor,
  product: Product,
  input: ProductInput,
  cost: number | null,
) {
  const patch: DocumentData = {};
  const changes: string[] = [];
  for (const [key, value] of Object.entries(input)) {
    const before = product[key as keyof ProductInput];
    if (value === before) continue;
    patch[key] = value;
    changes.push(`${key} ${before ?? "none"} → ${value ?? "none"}`);
  }
  if (!changes.length && cost === null) return;
  const batch = writeBatch(db);
  if (changes.length) batch.update(ref(actor, "inventory", product.id), { ...patch, ...stamp() });
  if (cost !== null) {
    setCost(batch, actor, product.id, cost);
    changes.push("cost price");
  }
  addAudit(batch, actor, "POS", "edited", `Product "${product.name}": ${changes.join(", ")}`);
  commit(batch);
}

export function removeProduct(actor: Actor, product: Product) {
  const batch = writeBatch(db);
  // Hidden rather than erased, so other devices hear about it.
  batch.update(ref(actor, "inventory", product.id), {
    deletedAt: new Date().toISOString(),
    ...stamp(),
  });
  addAudit(batch, actor, "POS", "deleted", `Product "${product.name}"`);
  commit(batch);
}

export interface CartLine {
  product: Product;
  pack: boolean;
  qty: number;
  price: number;
}

export interface Checkout {
  lines: CartLine[];
  discount: number;
  taxRate: number;
  method: Method;
  paidNow: number;
  /** Credit sales: an existing ledger, or a name for a new one. */
  customer: { id: string; name: string } | null;
}

function nextBillNo(shopId: string) {
  const key = `erp-bill:${shopId}`;
  const n = Number(window.localStorage.getItem(key) ?? 0) + 1;
  window.localStorage.setItem(key, String(n));
  // Each device numbers its own bills, so this works offline without clashes.
  return `${deviceId().slice(0, 3).toUpperCase()}-${n}`;
}

const ledgerEntry = (
  actor: Actor,
  type: "item" | "payment",
  description: string,
  value: number,
) => ({
  type,
  description,
  amount: value,
  date: new Date().toISOString(),
  by: actor.name,
});

export function completeSale(actor: Actor, checkout: Checkout): Sale {
  const id = uid();
  const at = new Date().toISOString();
  const no = nextBillNo(actor.shopId);
  const moves = new Map<string, Map<string, number>>();
  // What each product has left as the lines take from it in turn.
  const left = new Map<string, Product["batches"]>();
  const lines: SaleLine[] = checkout.lines.map(({ product, pack, qty, price }) => {
    const factor = pack ? product.packSize : 1;
    const batches = left.get(product.id) ?? structuredClone(product.batches);
    const takes = takeStock({ batches }, qty * factor);
    for (const take of takes) {
      const before = batches[take.b] ?? { q: 0, exp: "" };
      batches[take.b] = { ...before, q: round3(before.q - take.q) };
      addMove(moves, product.id, take.b, -take.q);
    }
    left.set(product.id, batches);
    return {
      id: product.id,
      name: product.name,
      unit: pack ? product.packName : product.unit,
      factor,
      qty,
      price,
      takes,
    };
  });
  const sums = totals(lines, checkout.discount, checkout.taxRate);
  const credit = checkout.method === "credit" ? checkout.customer : null;
  const customerId = credit ? credit.id || uid() : "";
  const paidNow = credit ? round2(Math.min(checkout.paidNow, sums.total)) : 0;

  const sale: Sale = {
    id,
    no,
    at,
    uid: actor.uid,
    by: actor.name,
    lines,
    ...sums,
    taxRate: checkout.taxRate,
    method: checkout.method,
    paidNow,
    customerId,
    customerName: credit?.name ?? "",
    status: "done",
    returns: {},
  };
  const batch = writeBatch(db);
  const { id: _id, returns: _returns, ...record } = sale;
  batch.set(ref(actor, "sales", id), { ...record, ...stamp() });
  moveStock(batch, actor, moves);

  if (credit) {
    const summary = lines.map((l) => `${l.qty} ${l.name}`).join(", ");
    const entries: DocumentData = {
      [id]: ledgerEntry(actor, "item", `Bill ${no}: ${summary}`.slice(0, 200), sums.total),
      ...(paidNow > 0
        ? { [`${id}p`]: ledgerEntry(actor, "payment", `Paid on bill ${no}`, paidNow) }
        : {}),
    };
    if (credit.id)
      batch.update(ref(actor, "customers", customerId), {
        ...Object.fromEntries(Object.entries(entries).map(([k, v]) => [`entries.${k}`, v])),
        updatedAt: at,
        ...stamp(),
      });
    else
      batch.set(ref(actor, "customers", customerId), {
        name: credit.name,
        contact: "",
        entries,
        paidMonths: [],
        createdAt: at,
        updatedAt: at,
        ...stamp(),
      });
  }
  addAudit(
    batch,
    actor,
    "POS",
    "created",
    `Bill ${no}: ${lines.length} item(s), ${rs(sums.total)}, ${METHOD_LABELS[checkout.method]}${
      credit ? ` to ${credit.name}` : ""
    }`,
  );
  commit(batch);
  return sale;
}

/** A credit note in the customer's ledger. Not a payment, so it does not count as one. */
function creditNote(batch: WriteBatch, actor: Actor, sale: Sale, value: number, what: string) {
  batch.update(ref(actor, "customers", sale.customerId), {
    [`entries.${uid()}`]: ledgerEntry(actor, "item", `${what} bill ${sale.no}`, -value),
    updatedAt: new Date().toISOString(),
    ...stamp(),
  });
}

/** For a bill made by mistake: everything on it goes back. The bill is kept. */
export function cancelSale(actor: Actor, sale: Sale, reason: string) {
  const moves = new Map<string, Map<string, number>>();
  for (const line of sale.lines) for (const t of line.takes) addMove(moves, line.id, t.b, t.q);
  const batch = writeBatch(db);
  batch.update(ref(actor, "sales", sale.id), {
    status: "cancelled",
    cancel: { at: new Date().toISOString(), by: actor.name, reason },
    ...stamp(),
  });
  moveStock(batch, actor, moves);
  if (sale.customerId) creditNote(batch, actor, sale, sale.total, "Cancelled");
  addAudit(batch, actor, "POS", "deleted", `Cancelled bill ${sale.no} (${reason})`);
  commit(batch);
}

export function returnSale(
  actor: Actor,
  sale: Sale,
  picks: { i: number; qty: number }[],
  reason: string,
  refund: "cash" | "credit",
) {
  const moves = new Map<string, Map<string, number>>();
  let value = 0;
  for (const { i, qty } of picks) {
    value = round2(value + lineValue(sale, i, qty));
    for (const t of putBack(sale, i, qty)) addMove(moves, sale.lines[i]!.id, t.b, t.q);
  }
  const batch = writeBatch(db);
  const record: SaleReturn = {
    at: new Date().toISOString(),
    by: actor.name,
    reason,
    lines: picks,
    amount: value,
    refund,
  };
  batch.update(ref(actor, "sales", sale.id), { [`returns.${uid()}`]: record, ...stamp() });
  moveStock(batch, actor, moves);
  if (refund === "credit" && sale.customerId) creditNote(batch, actor, sale, value, "Return on");
  addAudit(batch, actor, "POS", "edited", `Return on bill ${sale.no}: ${rs(value)} (${reason})`);
  commit(batch);
}

/** Sets a batch to what was counted on the shelf. */
export function adjustStock(
  actor: Actor,
  product: Product,
  batchId: string,
  counted: number,
  reason: string,
) {
  const before = product.batches[batchId]?.q ?? 0;
  const batch = writeBatch(db);
  moveStock(batch, actor, new Map([[product.id, new Map([[batchId, counted - before]])]]));
  addAudit(
    batch,
    actor,
    "POS",
    "edited",
    `Stock of "${product.name}": ${before} → ${counted} (${reason})`,
  );
  commit(batch);
}

export interface PurchaseLine {
  product: Product;
  qty: number;
  cost: number;
  expiry: string;
}

export function recordPurchase(
  actor: Actor,
  supplier: { id: string; name: string },
  lines: PurchaseLine[],
  paid: number,
) {
  const id = uid();
  const at = new Date().toISOString();
  const total = round2(lines.reduce((s, l) => s + l.qty * l.cost, 0));
  const batch = writeBatch(db);
  batch.set(ref(actor, "purchases", id), {
    supplierId: supplier.id || id,
    supplierName: supplier.name,
    lines: lines.map((l) => ({
      id: l.product.id,
      name: l.product.name,
      qty: l.qty,
      cost: l.cost,
      exp: l.expiry,
    })),
    total,
    paid,
    at,
    by: actor.name,
    uid: actor.uid,
    ...stamp(),
  });

  // One write for each product, however many lines name it.
  const patches = new Map<string, DocumentData>();
  const loose = new Map<string, number>();
  lines.forEach((l, i) => {
    const patch: DocumentData = patches.get(l.product.id) ?? stamp();
    if (l.expiry) patch[`batches.p${id}${i}`] = { q: l.qty, exp: l.expiry };
    else loose.set(l.product.id, (loose.get(l.product.id) ?? 0) + l.qty);
    patches.set(l.product.id, patch);
    setCost(batch, actor, l.product.id, l.cost);
  });
  for (const [productId, patch] of patches) {
    const q = loose.get(productId);
    if (q) patch[`batches.${LOOSE}.q`] = increment(q);
    batch.update(ref(actor, "inventory", productId), patch);
  }

  const entry = (type: "bill" | "payment", value: number) => ({
    type,
    amount: value,
    date: at,
    note: type === "bill" ? "Stock received" : "Paid on delivery",
    by: actor.name,
  });
  const entries = {
    [id]: entry("bill", total),
    ...(paid > 0 ? { [`${id}p`]: entry("payment", paid) } : {}),
  };
  if (supplier.id)
    batch.update(ref(actor, "suppliers", supplier.id), {
      ...Object.fromEntries(Object.entries(entries).map(([k, v]) => [`entries.${k}`, v])),
      ...stamp(),
    });
  else
    batch.set(ref(actor, "suppliers", id), {
      name: supplier.name,
      phone: "",
      entries,
      ...stamp(),
    });
  addAudit(
    batch,
    actor,
    "POS",
    "created",
    `Stock from ${supplier.name}: ${lines.length} line(s), ${rs(total)}, paid ${rs(paid)}`,
  );
  commit(batch);
}

export function paySupplier(actor: Actor, supplier: Supplier, value: number, note: string) {
  const batch = writeBatch(db);
  batch.update(ref(actor, "suppliers", supplier.id), {
    [`entries.${uid()}`]: {
      type: "payment",
      amount: value,
      date: new Date().toISOString(),
      note,
      by: actor.name,
    },
    ...stamp(),
  });
  addAudit(batch, actor, "POS", "created", `Paid ${supplier.name} ${rs(value)}`);
  commit(batch);
}

export function setSupplierPhone(actor: Actor, supplier: Supplier, phone: string) {
  const batch = writeBatch(db);
  batch.update(ref(actor, "suppliers", supplier.id), { phone, ...stamp() });
  addAudit(batch, actor, "POS", "edited", `Phone of supplier ${supplier.name}`);
  commit(batch);
}

export function closeDay(actor: Actor, closing: Omit<Closing, "id" | "at" | "by">) {
  const batch = writeBatch(db);
  batch.set(ref(actor, "closings", uid()), {
    ...closing,
    at: new Date().toISOString(),
    by: actor.name,
    uid: actor.uid,
    ...stamp(),
  });
  addAudit(
    batch,
    actor,
    "POS",
    "created",
    `Cash closing ${closing.date}: counted ${rs(closing.counted)}, difference ${rs(closing.difference)}`,
  );
  commit(batch);
}

/** Adds what the shop does not already have, matched by barcode or name. */
export function importProducts(
  actor: Actor,
  rows: ImportRow[],
  existing: Product[],
  withCosts: boolean,
) {
  const names = new Set(existing.map((p) => p.name.toLowerCase()));
  const codes = new Set(existing.map((p) => p.barcode).filter(Boolean));
  const fresh = rows.filter((row) => {
    const name = row.name.toLowerCase();
    if (names.has(name) || (row.barcode && codes.has(row.barcode))) return false;
    names.add(name);
    if (row.barcode) codes.add(row.barcode);
    return true;
  });
  // A batch holds 500 writes; a product may take two.
  for (let start = 0; start < fresh.length; start += 200) {
    const part = fresh.slice(start, start + 200);
    const batch = writeBatch(db);
    for (const { stock, cost, ...row } of part) {
      const id = uid();
      batch.set(ref(actor, "inventory", id), {
        ...row,
        packName: "box",
        packPrice: null,
        batches:
          stock > 0 ? { [row.expiry ? `o${id}` : LOOSE]: { q: stock, exp: row.expiry } } : {},
        addedAt: new Date().toISOString(),
        ...stamp(),
      });
      if (withCosts && cost !== null) setCost(batch, actor, id, cost);
    }
    addAudit(batch, actor, "POS", "created", `Imported ${part.length} products`);
    commit(batch);
  }
  return { added: fresh.length, skipped: rows.length - fresh.length };
}
