/**
 * Copies records that earlier versions saved in this browser into the shop.
 * The local copies are left untouched.
 */
import { collection, doc, getDocs, serverTimestamp, writeBatch } from "firebase/firestore";
import { addAudit, type Actor } from "./audit";
import { db } from "./firebase";
import type { InventoryItem } from "./pos-store";
import type { Customer } from "./store";

export interface LocalRecords {
  id: string;
  label: string;
  customers: Customer[];
  inventory: InventoryItem[];
}

function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(window.localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function findLocalRecords(): LocalRecords[] {
  const accounts = read<{ uid: string; email: string }[]>("erp-dev-users-v1", []);
  const ledger = (key: string) => read<{ customers?: Customer[] }>(key, {}).customers ?? [];
  const shared: LocalRecords = {
    id: "shared",
    label: "Older records shared on this device",
    customers: ledger("zeeshan-medical-khatta-v1"),
    inventory: [],
  };
  const perAccount = accounts.map((a) => ({
    id: a.uid,
    label: `Records of ${a.email}`,
    customers: ledger(`erp-khata-v1:${a.uid}`),
    inventory: read<InventoryItem[]>(`erp-pos-inventory-v1:${a.uid}`, []),
  }));
  return [shared, ...perAccount].filter((r) => r.customers.length || r.inventory.length);
}

/** Adds only what the shop does not have yet, so newer cloud edits are never overwritten. */
export async function importRecords(actor: Actor, records: LocalRecords) {
  const col = (name: string) => collection(db, "shops", actor.shopId, name);
  const existing = async (name: string) =>
    new Set((await getDocs(col(name))).docs.map((d) => d.id));
  const [haveCustomers, haveItems] = await Promise.all([
    existing("customers"),
    existing("inventory"),
  ]);
  const customers = records.customers.filter((c) => !haveCustomers.has(c.id));
  const inventory = records.inventory.filter((i) => !haveItems.has(i.id));

  const writes = [
    ...customers.map(({ id, entries, ...c }) => ({
      ref: doc(col("customers"), id),
      data: {
        ...c,
        createdAt: c.updatedAt,
        entries: Object.fromEntries(entries.map(({ id: entryId, ...e }) => [entryId, e])),
      },
    })),
    ...inventory.map(({ id, ...item }) => ({ ref: doc(col("inventory"), id), data: item })),
  ];

  // Firestore accepts at most 500 writes per batch.
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db);
    const part = writes.slice(i, i + 400);
    part.forEach((w) => batch.set(w.ref, { ...w.data, syncedAt: serverTimestamp() }));
    for (const [section, name, noun] of [
      ["Credit", "customers", "ledgers"],
      ["POS", "inventory", "inventory items"],
    ] as const) {
      const n = part.filter((w) => w.ref.parent.id === name).length;
      if (n) addAudit(batch, actor, section, "created", `Imported ${n} ${noun} from a device`);
    }
    await batch.commit();
  }
  return { customers: customers.length, inventory: inventory.length };
}
