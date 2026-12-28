/**
 * A collection that is kept on the device and only topped up with what changed.
 *
 * Firestore charges a read for every document a query returns, so asking for a
 * whole collection each time the app opens uses up the daily quota. Instead the
 * screen is drawn from the device's copy, and the server is asked only for
 * documents stamped after the last one received.
 */
import * as React from "react";
import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  Timestamp,
  where,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from "firebase/firestore";
import { toast } from "sonner";
import { db } from "./firebase";

export const SYNC_PREFIX = "erp-sync:";

// Read a little before the newest stamp seen, in case two writes landed together.
const MARGIN = 5_000;
// A complete re-read now and then repairs anything the top-ups could have missed.
const FULL_EVERY = 7 * 24 * 60 * 60 * 1000;
// Devices still running the previous version do not stamp their changes. Until this
// date, their ledgers are also found by the time written on the device.
const OLD_VERSIONS_UNTIL = Date.parse("2027-03-01");

interface Cursor {
  /** Server time of the newest document received. */
  since: number;
  fullAt: number;
  /** Device time of the last successful check. */
  checkedAt: number;
}

export interface SyncOptions {
  /** The field holding the server time of the last change. */
  field: string;
  /** What to read the first time, and what to show from the device. */
  base?: Query;
  /** Ledgers only: also notice changes made by the previous version of the app. */
  oldVersions?: { deletedPath: string };
}

export function useSynced<T>(
  path: string,
  userId: string,
  convert: (d: QueryDocumentSnapshot) => T | null,
  { field, base, oldVersions }: SyncOptions,
) {
  const [items, setItems] = React.useState<T[]>([]);
  const [ready, setReady] = React.useState(false);
  // Kept in refs: they are recreated on every render, but mean the same thing.
  const options = React.useRef({ convert, base, oldVersions });

  React.useEffect(() => {
    const { convert, base, oldVersions } = options.current;
    const col = collection(db, path);
    const everything = base ?? col;
    const key = `${SYNC_PREFIX}${userId}:${path}`;
    const known = new Map<string, T>();
    const stops: (() => void)[] = [];
    let live = true;
    let started = false;
    setItems([]);
    setReady(false);

    const fail = () => toast.error("Could not load the latest records.", { id: "sync" });
    const watch = (q: Query, onServer: (s: QuerySnapshot) => void) => {
      const stop = onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snap) => !snap.metadata.fromCache && onServer(snap),
        fail,
      );
      stops.push(stop);
      return stop;
    };
    const newest = (snap: QuerySnapshot, from: number) =>
      snap.docChanges().reduce((max, { doc: d }) => {
        const at = d.metadata.hasPendingWrites ? null : d.get(field);
        return at instanceof Timestamp ? Math.max(max, at.toMillis()) : max;
      }, from);
    const save = (cursor: Cursor) => window.localStorage.setItem(key, JSON.stringify(cursor));
    const saved = (): Cursor | null => {
      try {
        return JSON.parse(window.localStorage.getItem(key) ?? "null") as Cursor | null;
      } catch {
        return null;
      }
    };

    const topUp = (start: Cursor) => {
      let cursor = start;
      const after = Timestamp.fromMillis(Math.max(0, cursor.since - MARGIN));
      watch(query(col, where(field, ">", after)), (snap) => {
        cursor = { ...cursor, since: newest(snap, cursor.since), checkedAt: Date.now() };
        save(cursor);
        setReady(true);
      });
      if (!oldVersions || Date.now() > OLD_VERSIONS_UNTIL) return;
      const lately = new Date(start.checkedAt - 60 * 60 * 1000).toISOString();
      watch(query(col, where("updatedAt", ">", lately)), () => {});
      watch(
        query(collection(db, oldVersions.deletedPath), where("deletedAt", ">", lately)),
        (s) => {
          // Asking for the ledger itself removes it from the device.
          for (const c of s.docChanges())
            if (c.type === "added") getDocFromServer(doc(col, c.doc.id)).catch(() => {});
        },
      );
    };

    const connect = (haveCopy: boolean) => {
      const cursor = saved();
      if (haveCopy && cursor && Date.now() - cursor.fullAt < FULL_EVERY) return topUp(cursor);
      const stop = watch(everything, (snap) => {
        stop();
        const first = { since: newest(snap, 0), fullAt: Date.now(), checkedAt: Date.now() };
        save(first);
        setReady(true);
        if (live) topUp(first);
      });
    };

    // Reads the device only, so it costs nothing and works offline. It also shows
    // whatever the server listeners bring in, and changes made here.
    stops.push(
      onSnapshot(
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
          setItems([...known.values()]);
          if (!snap.empty) setReady(true);
          if (!started) {
            started = true;
            connect(!snap.empty);
          }
        },
        fail,
      ),
    );
    // Offline with nothing saved yet: show the empty screen rather than waiting.
    const patience = window.setTimeout(() => setReady(true), navigator.onLine ? 8000 : 500);

    return () => {
      live = false;
      window.clearTimeout(patience);
      stops.forEach((s) => s());
    };
  }, [path, userId, field]);

  return { items, ready };
}
