import * as React from "react";
import { collection, doc, onSnapshot, writeBatch } from "firebase/firestore";
import { toast } from "sonner";
import { addAudit, commit, type Actor } from "./audit";
import { db } from "./firebase";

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

export function useInventory(actor: Actor) {
  const [items, setItems] = React.useState<InventoryItem[]>([]);
  const { shopId } = actor;

  React.useEffect(
    () =>
      onSnapshot(
        collection(db, "shops", shopId, "inventory"),
        (snap) =>
          setItems(
            snap.docs
              .map((d) => ({ ...(d.data() as Omit<InventoryItem, "id">), id: d.id }))
              .sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
          ),
        () => toast.error("Could not load the inventory."),
      ),
    [shopId],
  );

  const ref = (id: string) => doc(db, "shops", shopId, "inventory", id);

  const addItem = (input: Omit<InventoryItem, "id" | "addedAt">) => {
    const batch = writeBatch(db);
    batch.set(ref(uid()), { ...input, addedAt: new Date().toISOString() });
    addAudit(batch, actor, "POS", "created", `Inventory item "${input.name}"`);
    commit(batch);
  };

  const removeItem = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const batch = writeBatch(db);
    batch.delete(ref(id));
    addAudit(batch, actor, "POS", "deleted", `Inventory item "${item.name}"`);
    commit(batch);
  };

  return { items, addItem, removeItem };
}
