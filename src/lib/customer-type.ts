/**
 * Customer types. A customer is Regular unless marked otherwise, and becomes a
 * Defaulter after owing money for three months without paying anything.
 */
import type { Customer } from "./store";

export type CustomerType = "regular" | "defaulter" | "star";

export const TYPE_LABELS: Record<CustomerType, string> = {
  regular: "Regular",
  defaulter: "Defaulter",
  star: "Star customer",
};

export const DEFAULTER_MONTHS = 3;

// When the unpaid stretch began: the start of the debt, or the latest payment
// since then. null when nothing is owed. A changed ledger is a new object.
const unpaid = new WeakMap<Customer, number | null>();
function unpaidSince(c: Customer) {
  let since = unpaid.get(c);
  if (since === undefined) {
    let balance = 0;
    since = null;
    // Entries are sorted, oldest first.
    for (const e of c.entries) {
      const before = balance;
      balance += e.type === "item" ? e.amount : -e.amount;
      if (balance <= 0) since = null;
      else if (before <= 0 || e.type === "payment") since = Date.parse(e.date);
    }
    unpaid.set(c, since);
  }
  return since;
}

export function isOverdue(c: Customer, now = new Date()) {
  const since = unpaidSince(c);
  if (since === null) return false;
  // Choosing a type by hand gives the customer another three months.
  const from = Math.max(since, c.typeSetAt ? Date.parse(c.typeSetAt) : 0);
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() - DEFAULTER_MONTHS);
  return from < limit.getTime();
}

export function typeOf(c: Customer, now?: Date): CustomerType {
  if (c.type === "defaulter" || isOverdue(c, now)) return "defaulter";
  return c.type ?? "regular";
}
