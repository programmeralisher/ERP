import * as React from "react";

export interface InventoryItem {
  id: string;
  name: string;
  regNo: string;
  expiry: string; // yyyy-mm-dd or ""
  category: string;
  price: number | null;
  addedAt: string;
}

const keyFor = (uid: string) => `erp-pos-inventory-v1:${uid}`;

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

export function useInventory(userId: string) {
  const [items, setItems] = React.useState<InventoryItem[]>([]);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(keyFor(userId));
      setItems(raw ? (JSON.parse(raw) as InventoryItem[]) : []);
    } catch {
      setItems([]);
    }
    setReady(true);
  }, [userId]);

  React.useEffect(() => {
    if (!ready) return;
    window.localStorage.setItem(keyFor(userId), JSON.stringify(items));
  }, [items, ready, userId]);

  const addItem = React.useCallback((input: Omit<InventoryItem, "id" | "addedAt">) => {
    setItems((list) => [{ ...input, id: uid(), addedAt: new Date().toISOString() }, ...list]);
  }, []);

  const removeItem = React.useCallback((id: string) => {
    setItems((list) => list.filter((i) => i.id !== id));
  }, []);

  return { items, addItem, removeItem };
}
