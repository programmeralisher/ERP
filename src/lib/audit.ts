/** Audit log: every Credit and POS change is written in the same batch as the change. */
import * as React from "react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  type DocumentData,
  type DocumentReference,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from "firebase/firestore";
import { toast } from "sonner";
import { db } from "./firebase";
import { notifyWrite } from "./sync";
import { useSynced } from "./synced";

export type Section = "Credit" | "POS";
export type Action = "created" | "edited" | "deleted";

/** Who is making a change, and in which shop. */
export interface Actor {
  uid: string;
  name: string;
  shopId: string;
}

export interface AuditEntry {
  id: string;
  userId: string;
  userName: string;
  section: Section;
  action: Action;
  details: string;
  timestamp: Date;
}

export const AUDIT_LIMIT = 200;

const toAudit = (d: QueryDocumentSnapshot): AuditEntry => {
  const data = d.data({ serverTimestamps: "estimate" });
  return { ...data, id: d.id, timestamp: data["timestamp"].toDate() } as AuditEntry;
};

export function addAudit(
  // A batch or a transaction.
  batch: { set: (ref: DocumentReference, data: DocumentData) => unknown },
  actor: Actor,
  section: Section,
  action: Action,
  details: string,
) {
  batch.set(doc(collection(db, "shops", actor.shopId, "auditLogs")), {
    userId: actor.uid,
    userName: actor.name,
    section,
    action,
    details: details.slice(0, 1000),
    timestamp: serverTimestamp(),
  });
}

/**
 * Sends a batch without blocking the screen: listeners show the change at once,
 * and it syncs when the connection allows.
 */
export function commit(batch: WriteBatch) {
  batch.commit().catch(() => {
    toast.error("That change was not saved. Check your connection and access.");
  });
  notifyWrite();
}

/** Owner only. `from` is inclusive, `to` exclusive. */
export function useAuditLog(
  shopId: string,
  userId: string,
  from: number | null,
  to: number | null,
) {
  const path = `shops/${shopId}/auditLogs`;
  // The newest entries are kept on the device and only new ones are fetched.
  const latest = useSynced(path, userId, toAudit, {
    field: "timestamp",
    base: query(collection(db, path), orderBy("timestamp", "desc"), limit(AUDIT_LIMIT)),
    // Entries are never changed, so they are not read a second time.
    refresh: false,
  });
  const [ranged, setRanged] = React.useState<AuditEntry[]>([]);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    setRanged([]);
    setError("");
    if (from === null || to === null) return;
    return onSnapshot(
      query(
        collection(db, path),
        where("timestamp", ">=", Timestamp.fromMillis(from)),
        where("timestamp", "<", Timestamp.fromMillis(to)),
        orderBy("timestamp", "desc"),
        limit(AUDIT_LIMIT),
      ),
      (snap) => setRanged(snap.docs.map(toAudit)),
      () => setError("Could not load the audit log."),
    );
  }, [path, from, to]);

  const all = React.useMemo(
    () => [...latest.items].sort((a, b) => +b.timestamp - +a.timestamp).slice(0, AUDIT_LIMIT),
    [latest.items],
  );
  return { entries: from === null ? all : ranged, error };
}
