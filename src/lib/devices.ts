/**
 * The shop's devices, kept in one small document, so each can take its own day for
 * the weekly full read. Costs one read a day and one write a week per device.
 */
import * as React from "react";
import { doc, getDocFromServer, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Slot } from "./schedule";

const DAY = 24 * 60 * 60 * 1000;
// A device not seen for this long gives up its day.
const GONE = 30 * DAY;

export function deviceId() {
  let id = window.localStorage.getItem("erp-device");
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => (n % 36).toString(36)).join(
      "",
    );
    window.localStorage.setItem("erp-device", id);
  }
  return id;
}

interface Saved extends Slot {
  checkedAt: number;
}

const key = (shopId: string) => `erp-slot:${shopId}`;

export function slotOf(shopId: string): Slot {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key(shopId)) ?? "null") as Saved | null;
    if (saved) return saved;
  } catch {
    // Unreadable; the next check replaces it.
  }
  return { index: 0, count: 1 };
}

async function checkIn(shopId: string) {
  const ref = doc(db, "shops", shopId, "meta", "devices");
  const me = deviceId();
  const now = Date.now();
  const all = ((await getDocFromServer(ref)).data()?.["d"] ?? {}) as Record<
    string,
    { at: number; seen: number }
  >;
  const mine = all[me];
  if (!mine || now - mine.seen > 7 * DAY) {
    all[me] = { at: mine?.at ?? now, seen: now };
    await setDoc(ref, { d: { [me]: all[me] } }, { merge: true });
  }
  const active = Object.entries(all)
    .filter(([id, d]) => id === me || now - d.seen < GONE)
    .sort(([a, x], [b, y]) => x.at - y.at || a.localeCompare(b))
    .map(([id]) => id);
  const saved: Saved = { index: active.indexOf(me), count: active.length, checkedAt: now };
  window.localStorage.setItem(key(shopId), JSON.stringify(saved));
}

export function useDeviceSlot(shopId: string) {
  React.useEffect(() => {
    const saved = slotOf(shopId) as Partial<Saved>;
    if (!navigator.onLine || Date.now() - (saved.checkedAt ?? 0) < DAY) return;
    checkIn(shopId).catch((err) => console.warn("Device schedule not updated", err));
  }, [shopId]);
}
