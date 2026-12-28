import * as React from "react";
import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type UpdateData,
  type DocumentData,
} from "firebase/firestore";
import { toast } from "sonner";
import { addAudit, commit, type Action, type Actor } from "./audit";
import { TYPE_LABELS, type CustomerType } from "./customer-type";
import { db } from "./firebase";
import { useSynced } from "./synced";
import { setShopWhatsapp, type Shop } from "./shop";
import { LAST_THEME_KEY, applyTheme, toThemeId, type ThemeId } from "./themes";

export type EntryType = "item" | "payment";

export interface Entry {
  id: string;
  type: EntryType;
  description: string;
  amount: number;
  date: string; // ISO
  by?: string; // who recorded it
}

/** An entry that was erased with the shop's secret key. */
export interface Removed extends Entry {
  removedBy: string;
  removedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  contact: string;
  entries: Entry[];
  paidMonths: string[]; // e.g. "2026-08"
  createdAt: string; // ISO
  updatedAt: string; // ISO
  type?: CustomerType; // chosen by hand; see customer-type.ts
  typeSetAt?: string;
  removed: Removed[];
  /** Entries that could not be read and are left out. */
  damaged: number;
  deletedAt?: string;
  /** The entries it had when it was deleted; any others arrived afterwards. */
  deletedKeys?: string[];
}

export interface Settings {
  theme: ThemeId;
  whatsapp: string;
}

export interface AppData {
  customers: Customer[];
  /** Deleted ledgers, newest first. */
  deleted: Customer[];
  settings: Settings;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const monthKey = (d: Date | string = new Date()) => {
  const date = typeof d === "string" ? new Date(d) : d;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

export const fmtMoney = (n: number) =>
  "Rs " + Math.round(n).toLocaleString("en-PK", { maximumFractionDigits: 0 });

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

// A changed ledger is a new object, so a remembered balance is never stale.
const balances = new WeakMap<Customer, number>();
export const balanceOf = (c: Customer) => {
  let total = balances.get(c);
  if (total === undefined) {
    total = c.entries.reduce((s, e) => s + (e.type === "item" ? e.amount : -e.amount), 0);
    balances.set(c, total);
  }
  return total;
};

export const paidTotalOf = (c: Customer) =>
  c.entries.filter((e) => e.type === "payment").reduce((s, e) => s + e.amount, 0);

export const lastPaidLabel = (c: Customer) => {
  const last = lastPaymentOf(c);
  if (!last) return "No payment yet";
  const d = new Date(last.date);
  const year = d.getFullYear() === new Date().getFullYear() ? {} : ({ year: "2-digit" } as const);
  return `Last paid ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...year })}`;
};

export const lastPaymentOf = (c: Customer) =>
  c.entries
    .filter((e) => e.type === "payment")
    .sort((a, b) => +new Date(b.date) - +new Date(a.date))[0];

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** An entry as stored, or null if it cannot be used. */
function toEntry(id: string, v: unknown): Entry | null {
  const e = (v ?? {}) as Record<string, unknown>;
  const amount = Number(e["amount"]);
  const time = new Date(e["date"] as string | number);
  if (e["type"] !== "item" && e["type"] !== "payment") return null;
  if (!Number.isFinite(amount) || Number.isNaN(time.getTime())) return null;
  return {
    id,
    type: e["type"],
    description: text(e["description"]),
    amount,
    date: typeof e["date"] === "string" ? e["date"] : time.toISOString(),
    ...(text(e["by"]) ? { by: text(e["by"]) } : {}),
  };
}

/**
 * Firestore keeps entries as a map so two people can edit different entries at once.
 * Anything unreadable is left out and counted, so it cannot stop the app opening.
 */
export const toCustomer = (id: string, d: DocumentData): Customer => {
  const stored = Object.entries((d["entries"] ?? {}) as Record<string, unknown>);
  const entries = stored.flatMap(([entryId, v]) => toEntry(entryId, v) ?? []);
  const removed = Object.entries((d["removed"] ?? {}) as Record<string, DocumentData>).flatMap(
    ([entryId, v]) => {
      const e = toEntry(entryId, v);
      return e ? [{ ...e, removedBy: text(v["removedBy"]), removedAt: text(v["removedAt"]) }] : [];
    },
  );
  return {
    id,
    name: text(d["name"]) || "Unnamed",
    contact: text(d["contact"]),
    entries: entries.sort((a, b) => a.date.localeCompare(b.date)),
    removed,
    damaged: stored.length - entries.length,
    paidMonths: Array.isArray(d["paidMonths"]) ? d["paidMonths"] : [],
    createdAt: text(d["createdAt"]),
    updatedAt: text(d["updatedAt"]) || text(d["createdAt"]),
    ...(d["type"] ? { type: d["type"], typeSetAt: d["typeSetAt"] } : {}),
    ...(text(d["deletedAt"])
      ? {
          deletedAt: text(d["deletedAt"]),
          deletedKeys: Array.isArray(d["deletedKeys"]) ? d["deletedKeys"] : [],
        }
      : {}),
  };
};

/** The stored form of a ledger, used to bring one back from the old deleted list. */
const toRecord = (c: Customer) => ({
  name: c.name,
  contact: c.contact,
  paidMonths: c.paidMonths,
  createdAt: c.createdAt,
  updatedAt: new Date().toISOString(),
  ...(c.type ? { type: c.type, typeSetAt: c.typeSetAt ?? c.updatedAt } : {}),
  entries: Object.fromEntries(c.entries.map(({ id, ...e }) => [id, e])),
  syncedAt: serverTimestamp(),
});

export interface DeletedCustomer {
  customer: Customer;
  deletedAt: string;
  /** Deleted by the previous version, into its own list. */
  old: boolean;
}

export function useAppStore(actor: Actor, shop: Shop | null) {
  const { uid: userId, shopId, name: userName } = actor;
  const themeKey = `erp-theme:${userId}`;
  const [theme, setTheme] = React.useState<ThemeId>(() =>
    toThemeId(window.localStorage.getItem(themeKey)),
  );

  const { items: ledgers, ready } = useSynced(
    `shops/${shopId}/customers`,
    userId,
    (d) => toCustomer(d.id, d.data()),
    { field: "syncedAt", oldVersions: { deletedPath: `shops/${shopId}/deletedCustomers` } },
  );
  const { customers, deleted } = React.useMemo(() => {
    const sorted = [...ledgers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      customers: sorted.filter((c) => !c.deletedAt),
      deleted: sorted
        .filter((c) => c.deletedAt)
        .sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!)),
    };
  }, [ledgers]);

  // The theme is a preference of this device, not of the shop.
  React.useEffect(() => {
    window.localStorage.setItem(themeKey, theme);
    window.localStorage.setItem(LAST_THEME_KEY, theme);
    applyTheme(theme);
    return () => applyTheme("light");
  }, [theme, themeKey]);

  const whatsapp = shop?.whatsapp ?? "";
  const data = React.useMemo<AppData>(
    () => ({ customers, deleted, settings: { theme, whatsapp } }),
    [customers, deleted, theme, whatsapp],
  );

  const who = React.useMemo(
    () => ({ uid: userId, shopId, name: userName }),
    [userId, shopId, userName],
  );

  const ref = (id: string) => doc(db, "shops", shopId, "customers", id);
  const deletedRef = (id: string) => doc(db, "shops", shopId, "deletedCustomers", id);
  const find = (id: string) => customers.find((c) => c.id === id);

  const change = (id: string, patch: UpdateData<DocumentData>, action: Action, details: string) => {
    const batch = writeBatch(db);
    batch.update(ref(id), {
      ...patch,
      updatedAt: new Date().toISOString(),
      syncedAt: serverTimestamp(),
    });
    addAudit(batch, who, "Credit", action, details);
    commit(batch);
  };

  return {
    data,
    ready,
    addCustomer(name: string, contact: string) {
      const id = uid();
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.set(ref(id), {
        name,
        contact,
        entries: {},
        paidMonths: [],
        createdAt: now,
        updatedAt: now,
        syncedAt: serverTimestamp(),
      });
      addAudit(batch, who, "Credit", "created", `New ledger for ${name}`);
      commit(batch);
    },
    editCustomer(id: string, name: string, contact: string) {
      const c = find(id);
      if (!c) return;
      const changes: string[] = [];
      if (name !== c.name) changes.push(`name "${c.name}" → "${name}"`);
      if (contact !== c.contact) changes.push(`contact "${c.contact}" → "${contact}" for ${name}`);
      if (changes.length) change(id, { name, contact }, "edited", changes.join(", "));
    },
    setType(id: string, type: CustomerType) {
      const c = find(id);
      if (!c) return;
      change(
        id,
        { type, typeSetAt: new Date().toISOString() },
        "edited",
        `Marked ${c.name} as ${TYPE_LABELS[type]}`,
      );
    },
    /** Deleted ledgers, including those deleted by the previous version of the app. */
    useDeleted() {
      const [old, setOld] = React.useState<DeletedCustomer[] | null>(null);
      React.useEffect(
        () =>
          onSnapshot(
            collection(db, "shops", shopId, "deletedCustomers"),
            (snap) =>
              setOld(
                snap.docs.map((d) => ({
                  customer: toCustomer(d.id, d.data()),
                  deletedAt: String(d.data()["deletedAt"]),
                  old: true,
                })),
              ),
            () => toast.error("Could not load the deleted ledgers."),
          ),
        [],
      );
      if (!old) return null;
      return [
        ...deleted.map((c) => ({ customer: c, deletedAt: c.deletedAt!, old: false })),
        ...old,
      ].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
    },
    restoreCustomer({ customer: c, old }: DeletedCustomer) {
      const batch = writeBatch(db);
      if (old) {
        batch.set(ref(c.id), toRecord(c));
        batch.delete(deletedRef(c.id));
      } else
        batch.update(ref(c.id), {
          deletedAt: deleteField(),
          deletedKeys: deleteField(),
          updatedAt: new Date().toISOString(),
          syncedAt: serverTimestamp(),
        });
      addAudit(batch, who, "Credit", "created", `Recovered ledger of ${c.name}`);
      commit(batch);
    },
    /** Owner only. The ledger is hidden rather than erased, so it can be recovered. */
    deleteCustomer(id: string) {
      const c = find(id);
      if (!c) return;
      change(
        id,
        { deletedAt: new Date().toISOString(), deletedKeys: c.entries.map((e) => e.id) },
        "deleted",
        `Ledger of ${c.name} (${c.entries.length} entries, balance ${fmtMoney(balanceOf(c))})`,
      );
    },
    addEntry(customerId: string, entry: Omit<Entry, "id">) {
      const c = find(customerId);
      if (!c) return;
      const what =
        entry.type === "payment"
          ? `Payment ${fmtMoney(entry.amount)}`
          : `"${entry.description}" ${fmtMoney(entry.amount)}`;
      change(
        customerId,
        { [`entries.${uid()}`]: { ...entry, by: userName } },
        "created",
        `${what} in ${c.name}'s ledger`,
      );
    },
    editEntry(
      customerId: string,
      entryId: string,
      patch: { description?: string; amount?: number },
    ) {
      const c = find(customerId);
      const e = c?.entries.find((x) => x.id === entryId);
      if (!c || !e) return;
      const update: Record<string, string | number> = {};
      const changes: string[] = [];
      if (patch.description !== undefined && patch.description !== e.description) {
        update[`entries.${entryId}.description`] = patch.description;
        changes.push(`description "${e.description}" → "${patch.description}"`);
      }
      if (patch.amount !== undefined && patch.amount !== e.amount) {
        update[`entries.${entryId}.amount`] = patch.amount;
        changes.push(`amount ${fmtMoney(e.amount)} → ${fmtMoney(patch.amount)}`);
      }
      if (changes.length)
        change(customerId, update, "edited", `${c.name}'s ledger: ${changes.join(", ")}`);
    },
    /**
     * Erases one entry. The server checks the secret key, so this needs a connection.
     * Returns what went wrong, or "" once it is done.
     */
    async removeEntry(customerId: string, entryId: string, secretKey: string) {
      const c = find(customerId);
      const e = c?.entries.find((x) => x.id === entryId);
      if (!c || !e) return "";
      if (!navigator.onLine) return "Connect to the internet to erase an entry.";
      const what = `"${e.description}" ${fmtMoney(e.amount)} from ${c.name}'s ledger`;
      try {
        await runTransaction(db, async (tx) => {
          const stored = (await tx.get(ref(customerId))).data()?.["entries"]?.[entryId];
          if (!stored) return;
          tx.set(doc(db, "shops", shopId, "proofs", userId), {
            key: secretKey.trim(),
            at: serverTimestamp(),
          });
          tx.update(ref(customerId), {
            [`entries.${entryId}`]: deleteField(),
            [`removed.${entryId}`]: {
              ...stored,
              removedBy: userName,
              removedAt: new Date().toISOString(),
            },
            updatedAt: new Date().toISOString(),
            syncedAt: serverTimestamp(),
          });
          addAudit(tx, who, "Credit", "deleted", what);
        });
        return "";
      } catch (err) {
        return (err as { code?: string }).code === "permission-denied"
          ? "Wrong secret key."
          : "The entry was not erased. Check your connection and try again.";
      }
    },
    /** Records what is owed as paid, and marks the month. */
    markPaid(customerId: string, month: string) {
      const c = find(customerId);
      if (!c) return;
      const owed = balanceOf(c);
      const payment: Omit<Entry, "id"> = {
        type: "payment",
        description: "Payment received",
        amount: owed,
        date: new Date().toISOString(),
        by: userName,
      };
      change(
        customerId,
        {
          paidMonths: arrayUnion(month),
          ...(owed > 0 ? { [`entries.${uid()}`]: payment } : {}),
        },
        "edited",
        `Marked ${month} as paid for ${c.name}${owed > 0 ? `, payment ${fmtMoney(owed)}` : ""}`,
      );
    },
    setSettings(patch: Partial<Settings>) {
      if (patch.theme) setTheme(patch.theme);
      if (patch.whatsapp !== undefined)
        setShopWhatsapp(shopId, patch.whatsapp).catch(() =>
          toast.error("The WhatsApp number was not saved."),
        );
    },
  };
}

export type Store = ReturnType<typeof useAppStore>;
