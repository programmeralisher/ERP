/**
 * Payments and things that need the owner's attention. Worked out from the ledgers
 * already on the device, so it costs no extra reads and works offline.
 */
import * as React from "react";
import { fmtMoney, type AppData, type Customer } from "./store";

export interface Notice {
  id: string;
  important: boolean;
  text: string;
  /** "" when the time is not known. */
  time: string;
}

const RECENT_DAYS = 30;
const LIMIT = 100;

export function noticesOf({ customers, deleted }: AppData, isOwner: boolean): Notice[] {
  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
  const list: Notice[] = [];
  const who = (by?: string) => by || "Someone";

  const look = (c: Customer) => {
    for (const e of c.entries) {
      const late = !!c.deletedAt && !c.deletedKeys?.includes(e.id);
      const what =
        e.type === "payment"
          ? `a payment of ${fmtMoney(e.amount)}`
          : `"${e.description}" ${fmtMoney(e.amount)}`;
      // Kept however old, until the owner deals with it.
      if (late && isOwner)
        list.push({
          id: `late:${c.id}:${e.id}`,
          important: true,
          text: `${who(e.by)} tried to add ${what} to ${c.name}'s ledger, which you deleted. It is saved there; recover the ledger to see it.`,
          time: e.date,
        });
      else if (e.type === "payment" && e.date >= since)
        list.push({
          id: `pay:${c.id}:${e.id}`,
          important: false,
          text: `${e.by ? `${e.by} recorded` : "A"} payment of ${fmtMoney(e.amount)} ${e.by ? "for" : "was recorded for"} ${c.name}`,
          time: e.date,
        });
    }
    if (!isOwner) return;
    for (const r of c.removed)
      if (r.removedAt >= since)
        list.push({
          id: `removed:${c.id}:${r.id}`,
          important: true,
          text: `${who(r.removedBy)} erased "${r.description}" ${fmtMoney(r.amount)} from ${c.name}'s ledger`,
          time: r.removedAt,
        });
    if (c.damaged)
      list.push({
        id: `damaged:${c.id}:${c.damaged}`,
        important: true,
        text: `${c.damaged} damaged record(s) in ${c.name}'s ledger are hidden and not counted.`,
        time: "",
      });
  };
  customers.forEach(look);
  deleted.forEach(look);

  // Important ones are never pushed off the list by a busy day of payments.
  const newest = (a: Notice, b: Notice) => b.time.localeCompare(a.time);
  const important = list
    .filter((n) => n.important)
    .sort(newest)
    .slice(0, LIMIT);
  const others = list
    .filter((n) => !n.important)
    .sort(newest)
    .slice(0, LIMIT);
  return [...important, ...others].sort(newest);
}

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The notices, and which of them this person has not opened yet. */
export function useNotices(data: AppData, userId: string, isOwner: boolean) {
  const key = `erp-seen:${userId}`;
  const notices = React.useMemo(() => noticesOf(data, isOwner), [data, isOwner]);
  const raw = React.useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key) ?? "[]",
    () => "[]",
  );
  const seen = React.useMemo(() => new Set(JSON.parse(raw) as string[]), [raw]);
  const unread = notices.filter((n) => !seen.has(n.id));
  const markRead = React.useCallback(() => {
    window.localStorage.setItem(key, JSON.stringify(notices.map((n) => n.id)));
    listeners.forEach((l) => l());
  }, [key, notices]);
  return { notices, unread, markRead };
}
