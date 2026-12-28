import * as React from "react";
import { doc, serverTimestamp, writeBatch, type QueryDocumentSnapshot } from "firebase/firestore";
import { addAudit, commit, type Actor } from "./audit";
import { db } from "./firebase";
import { useSynced } from "./synced";

export interface InventoryItem {
  id: string;
  name: string;
  regNo: string;
  expiry: string; // yyyy-mm-dd or ""
  category: string;
  price: number | null;
  addedAt: string;
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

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

const toItem = (d: QueryDocumentSnapshot): InventoryItem | null => {
  const data = d.data();
  if (data["deletedAt"]) return null;
  return {
    id: d.id,
    name: String(data["name"] ?? ""),
    regNo: String(data["regNo"] ?? ""),
    expiry: String(data["expiry"] ?? ""),
    category: String(data["category"] ?? ""),
    price: typeof data["price"] === "number" ? data["price"] : null,
    addedAt: String(data["addedAt"] ?? ""),
  };
};

export function useInventory(actor: Actor) {
  const { shopId } = actor;
  const synced = useSynced(`shops/${shopId}/inventory`, actor.uid, toItem, { field: "syncedAt" });
  const items = React.useMemo(
    () => [...synced.items].sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
    [synced.items],
  );

  const ref = (id: string) => doc(db, "shops", shopId, "inventory", id);

  const addItem = (input: Omit<InventoryItem, "id" | "addedAt">) => {
    const batch = writeBatch(db);
    batch.set(ref(uid()), {
      ...input,
      addedAt: new Date().toISOString(),
      syncedAt: serverTimestamp(),
    });
    addAudit(batch, actor, "POS", "created", `Inventory item "${input.name}"`);
    commit(batch);
  };

  const removeItem = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const batch = writeBatch(db);
    // Hidden rather than erased, so other devices hear about it.
    batch.update(ref(id), {
      deletedAt: new Date().toISOString(),
      syncedAt: serverTimestamp(),
    });
    addAudit(batch, actor, "POS", "deleted", `Inventory item "${item.name}"`);
    commit(batch);
  };

  return { items, addItem, removeItem };
}
