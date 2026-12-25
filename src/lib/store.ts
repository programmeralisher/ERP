import * as React from "react";
import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  onSnapshot,
  writeBatch,
  type UpdateData,
  type DocumentData,
} from "firebase/firestore";
import { toast } from "sonner";
import { addAudit, commit, type Action, type Actor } from "./audit";
import { TYPE_LABELS, type CustomerType } from "./customer-type";
import { db } from "./firebase";
import { setShopWhatsapp, type Shop } from "./shop";
import { LAST_THEME_KEY, applyTheme, toThemeId, type ThemeId } from "./themes";

export type EntryType = "item" | "payment";

export interface Entry {
  id: string;
  type: EntryType;
  description: string;
  amount: number;
  date: string; // ISO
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
}

export interface Settings {
  theme: ThemeId;
  whatsapp: string;
}

export interface AppData {
  customers: Customer[];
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

export const lastPaymentOf = (c: Customer) =>
  c.entries
    .filter((e) => e.type === "payment")
    .sort((a, b) => +new Date(b.date) - +new Date(a.date))[0];

/** Firestore keeps entries as a map so two people can edit different entries at once. */
export const toCustomer = (id: string, d: DocumentData): Customer => ({
  id,
  name: d["name"],
  contact: d["contact"] ?? "",
  entries: Object.entries((d["entries"] ?? {}) as Record<string, Omit<Entry, "id">>)
    .filter(([, e]) => e.type)
    .map(([entryId, e]) => ({ ...e, id: entryId }))
    .sort((a, b) => a.date.localeCompare(b.date)),
  paidMonths: d["paidMonths"] ?? [],
  createdAt: d["createdAt"],
  updatedAt: d["updatedAt"],
  ...(d["type"] ? { type: d["type"], typeSetAt: d["typeSetAt"] } : {}),
});

/** The stored form of a ledger, used to move it to or from the deleted list. */
const toRecord = ({ id: _, entries, ...c }: Customer) => ({
  ...c,
  entries: Object.fromEntries(entries.map(({ id, ...e }) => [id, e])),
});

export interface DeletedCustomer {
  customer: Customer;
  deletedAt: string;
}

export function useAppStore(actor: Actor, shop: Shop | null) {
  const { uid: userId, shopId, name: userName } = actor;
  const themeKey = `erp-theme:${userId}`;
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [ready, setReady] = React.useState(false);
  const [theme, setTheme] = React.useState<ThemeId>(() =>
    toThemeId(window.localStorage.getItem(themeKey)),
  );

  React.useEffect(() => {
    const known = new Map<string, { created: string; c: Customer }>();
    return onSnapshot(
      collection(db, "shops", shopId, "customers"),
      (snap) => {
        for (const { type, doc: d } of snap.docChanges()) {
          if (type === "removed") known.delete(d.id);
          else
            known.set(d.id, {
              created: String(d.data()["createdAt"]),
              c: toCustomer(d.id, d.data()),
            });
        }
        setCustomers(
          [...known.values()].sort((a, b) => b.created.localeCompare(a.created)).map((x) => x.c),
        );
        setReady(true);
      },
      () => toast.error("Could not load the credit records."),
    );
  }, [shopId]);

  // The theme is a preference of this device, not of the shop.
  React.useEffect(() => {
    window.localStorage.setItem(themeKey, theme);
    window.localStorage.setItem(LAST_THEME_KEY, theme);
    applyTheme(theme);
    return () => applyTheme("light");
  }, [theme, themeKey]);

  const whatsapp = shop?.whatsapp ?? "";
  const data = React.useMemo<AppData>(
    () => ({ customers, settings: { theme, whatsapp } }),
    [customers, theme, whatsapp],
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
    batch.update(ref(id), { ...patch, updatedAt: new Date().toISOString() });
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
    /** Deleted ledgers, newest first; null while loading. */
    useDeleted() {
      const [list, setList] = React.useState<DeletedCustomer[] | null>(null);
      React.useEffect(
        () =>
          onSnapshot(
            collection(db, "shops", shopId, "deletedCustomers"),
            (snap) =>
              setList(
                snap.docs
                  .map((d) => ({
                    customer: toCustomer(d.id, d.data()),
                    deletedAt: String(d.data()["deletedAt"]),
                  }))
                  .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)),
              ),
            () => toast.error("Could not load the deleted ledgers."),
          ),
        [],
      );
      return list;
    },
    restoreCustomer(c: Customer) {
      const batch = writeBatch(db);
      batch.set(ref(c.id), toRecord(c));
      batch.delete(deletedRef(c.id));
      addAudit(batch, who, "Credit", "created", `Recovered ledger of ${c.name}`);
      commit(batch);
    },
    deleteCustomer(id: string) {
      const c = find(id);
      if (!c) return;
      const batch = writeBatch(db);
      // Kept aside so it can be recovered.
      batch.set(deletedRef(id), { ...toRecord(c), deletedAt: new Date().toISOString() });
      batch.delete(ref(id));
      addAudit(
        batch,
        who,
        "Credit",
        "deleted",
        `Ledger of ${c.name} (${c.entries.length} entries, balance ${fmtMoney(balanceOf(c))})`,
      );
      commit(batch);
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
        { [`entries.${uid()}`]: entry },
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
    removeEntry(customerId: string, entryId: string) {
      const c = find(customerId);
      const e = c?.entries.find((x) => x.id === entryId);
      if (!c || !e) return;
      change(
        customerId,
        { [`entries.${entryId}`]: deleteField() },
        "deleted",
        `"${e.description}" ${fmtMoney(e.amount)} from ${c.name}'s ledger`,
      );
    },
    markPaid(customerId: string, month: string) {
      const c = find(customerId);
      if (!c) return;
      change(
        customerId,
        { paidMonths: arrayUnion(month) },
        "edited",
        `Marked ${month} as paid for ${c.name}`,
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
