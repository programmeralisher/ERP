/**
 * A collection that is kept on the device and only topped up with what changed.
 *
 * Firestore charges a read for every document a query returns, so asking for a
 * whole collection each time the app opens uses up the daily quota. Instead the
 * screen is drawn from the device's copy, and the server is asked only for
 * documents stamped after the last one received. Each collection is watched once
 * however many screens use it, and not at all while the app is in the background.
 */
import * as React from "react";
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  query,
  Timestamp,
  where,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from "firebase/firestore";
import { toast } from "sonner";
import { slotOf } from "./devices";
import { db } from "./firebase";
import { fullReadDue } from "./schedule";

export const SYNC_PREFIX = "erp-sync:";

// Devices still running an old version do not stamp their changes. Until this date,
// their ledgers are also looked for by the time written on the device, twice a day.
const OLD_VERSIONS_UNTIL = Date.parse("2027-01-31");
const OLD_VERSIONS_EVERY = 12 * 60 * 60 * 1000;
// How long in the background before the server is left alone.
const PAUSE_AFTER = 2 * 60 * 1000;

interface Cursor {
  /** Server time of the newest document received, exact to the nanosecond. */
  s: number;
  n: number;
  fullAt: number;
  /** When changes from old versions were last looked for. */
  oldAt?: number | undefined;
}

export interface SyncOptions {
  /** The field holding the server time of the last change. */
  field: string;
  /** What to read the first time, and what to show from the device. */
  base?: Query;
  /** Ledgers only: also notice changes made by an old version of the app. */
  oldVersions?: { deletedPath: string };
  /** False for records that only grow, which are never read again in full. */
  refresh?: boolean;
  /** False to leave the collection alone, as when the rules would refuse it. */
  enabled?: boolean;
}

interface State<T> {
  items: T[];
  ready: boolean;
}

interface Store {
  state: State<unknown>;
  listeners: Set<() => void>;
  pause: () => void;
  resume: () => void;
}

const EMPTY: State<never> = { items: [], ready: false };
const stores = new Map<string, Store>();
let watching = false;

/** Documents received from the server, for measuring. Test builds only. */
const count = (snap: QuerySnapshot) => {
  if (import.meta.env["VITE_FIREBASE_EMULATORS"] !== "true") return;
  const w = window as unknown as { __erpReads?: number };
  w.__erpReads = (w.__erpReads ?? 0) + snap.docChanges().filter((c) => c.type !== "removed").length;
};

// Asking the server again after a long break is billed like a new query, so the
// listeners stop in the background and start again from the newest stamp.
function watchVisibility() {
  if (watching) return;
  watching = true;
  let timer = 0;
  let paused = false;
  const pause = () => {
    paused = true;
    stores.forEach((s) => s.pause());
  };
  const resume = () => {
    window.clearTimeout(timer);
    if (!paused) return;
    paused = false;
    stores.forEach((s) => s.resume());
  };
  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(timer);
    if (document.visibilityState === "visible") resume();
    else timer = window.setTimeout(pause, PAUSE_AFTER);
  });
  window.addEventListener("offline", pause);
  window.addEventListener("online", resume);
}

function start<T>(
  key: string,
  path: string,
  shopId: string,
  convert: (d: QueryDocumentSnapshot) => T | null,
  { field, base, oldVersions, refresh = true }: SyncOptions,
): Store {
  const col = collection(db, path);
  const everything = base ?? col;
  const known = new Map<string, T>();
  let server: (() => void)[] = [];
  let connected = false;
  let haveCopy = false;

  const store: Store = {
    state: EMPTY,
    listeners: new Set(),
    pause: () => {
      server.forEach((stop) => stop());
      server = [];
    },
    resume: () => connected && !server.length && connect(),
  };
  const publish = (ready: boolean) => {
    store.state = { items: [...known.values()], ready: ready || store.state.ready };
    store.listeners.forEach((l) => l());
  };
  const fail = () => {
    toast.error("Could not load the latest records.", { id: "sync" });
    store.pause();
    stopCache();
    // The next screen that needs it tries again.
    stores.delete(key);
  };

  const saved = (): Cursor | null => {
    try {
      const c = JSON.parse(window.localStorage.getItem(key) ?? "null");
      // The previous version stored milliseconds.
      if (c && typeof c.since === "number")
        return {
          s: Math.floor(c.since / 1000),
          n: (c.since % 1000) * 1e6,
          fullAt: c.fullAt,
          oldAt: c.checkedAt,
        };
      return c as Cursor | null;
    } catch {
      return null;
    }
  };
  const save = (cursor: Cursor) => window.localStorage.setItem(key, JSON.stringify(cursor));

  const newest = (snap: QuerySnapshot, from: Cursor) =>
    snap.docs.reduce((cursor, d) => {
      const at = d.metadata.hasPendingWrites ? null : d.get(field);
      return at instanceof Timestamp &&
        (at.seconds > cursor.s || (at.seconds === cursor.s && at.nanoseconds > cursor.n))
        ? { ...cursor, s: at.seconds, n: at.nanoseconds }
        : cursor;
    }, from);

  const watch = (q: Query, onServer: (s: QuerySnapshot) => void) => {
    const stop = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.fromCache) return;
        count(snap);
        onServer(snap);
      },
      fail,
    );
    server.push(stop);
    return stop;
  };

  const lookForOldChanges = async (cursor: Cursor) => {
    if (!oldVersions || Date.now() > OLD_VERSIONS_UNTIL) return;
    if (Date.now() - (cursor.oldAt ?? cursor.fullAt) < OLD_VERSIONS_EVERY) return;
    const startedAt = Date.now();
    const lately = new Date((cursor.oldAt ?? cursor.fullAt) - 10 * 60 * 1000).toISOString();
    const changed = await getDocsFromServer(query(col, where("updatedAt", ">", lately)));
    const gone = await getDocsFromServer(
      query(collection(db, oldVersions.deletedPath), where("deletedAt", ">", lately)),
    );
    count(changed);
    // Asking for the ledger itself removes it from the device.
    await Promise.all(gone.docs.map((d) => getDocFromServer(doc(col, d.id)).catch(() => {})));
    save({ ...(saved() ?? cursor), oldAt: startedAt });
  };

  const topUp = (from: Cursor) => {
    let cursor = from;
    watch(query(col, where(field, ">", new Timestamp(cursor.s, cursor.n))), (snap) => {
      cursor = newest(snap, { ...cursor, oldAt: saved()?.oldAt ?? cursor.oldAt });
      save(cursor);
      publish(true);
    });
    lookForOldChanges(from).catch((err) => console.warn("Old changes not checked", err));
  };

  const connect = () => {
    const cursor = saved();
    if (haveCopy && cursor && !(refresh && fullReadDue(cursor.fullAt, slotOf(shopId))))
      return topUp(cursor);
    const stop = watch(everything, (snap) => {
      stop();
      server = server.filter((s) => s !== stop);
      const now = Date.now();
      const first = newest(snap, { s: 0, n: 0, fullAt: now, oldAt: now });
      save(first);
      haveCopy = !snap.empty;
      publish(true);
      topUp(first);
    });
  };

  // Reads the device only, so it costs nothing and works offline. It also shows
  // whatever the server listeners bring in, and changes made here.
  const stopCache = onSnapshot(
    everything,
    { source: "cache" },
    (snap) => {
      for (const { type, doc: d } of snap.docChanges()) {
        let value: T | null = null;
        try {
          if (type !== "removed") value = convert(d);
        } catch (err) {
          // One damaged record must not stop the rest from loading.
          console.warn("Unreadable record", path, d.id, err);
        }
        if (value === null) known.delete(d.id);
        else known.set(d.id, value);
      }
      if (!snap.empty) haveCopy = true;
      publish(!snap.empty);
      if (!connected) {
        connected = true;
        if (navigator.onLine) connect();
        else window.addEventListener("online", () => store.resume(), { once: true });
      }
    },
    fail,
  );
  // Offline with nothing saved yet: show the empty screen rather than waiting.
  window.setTimeout(() => publish(true), navigator.onLine ? 8000 : 500);
  return store;
}

export function useSynced<T>(
  path: string,
  userId: string,
  convert: (d: QueryDocumentSnapshot) => T | null,
  options: SyncOptions,
): State<T> {
  const key = `${SYNC_PREFIX}${userId}:${path}`;
  const enabled = options.enabled !== false;
  // Kept in a ref: recreated on every render, but meaning the same thing.
  const latest = React.useRef({ convert, options });
  latest.current = { convert, options };

  const subscribe = React.useCallback(
    (changed: () => void) => {
      if (!enabled) return () => {};
      watchVisibility();
      let store = stores.get(key);
      if (!store) {
        const { convert, options } = latest.current;
        store = start(key, path, path.split("/")[1] ?? "", convert, options);
        stores.set(key, store);
      }
      store.listeners.add(changed);
      return () => store.listeners.delete(changed);
    },
    [key, path, enabled],
  );
  const snapshot = () => (enabled ? (stores.get(key)?.state ?? EMPTY) : EMPTY) as State<T>;
  return React.useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Asks the device to keep the records even when it runs short of space. */
export const keepStorage = () => {
  navigator.storage?.persist?.().catch(() => {});
};
