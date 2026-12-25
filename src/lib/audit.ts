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
  type WriteBatch,
} from "firebase/firestore";
import { toast } from "sonner";
import { db } from "./firebase";
import { notifyWrite } from "./sync";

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

export const AUDIT_LIMIT = 500;

export function addAudit(
  batch: WriteBatch,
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
export function useAuditLog(shopId: string, from: number | null, to: number | null) {
  const [entries, setEntries] = React.useState<AuditEntry[]>([]);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    const range =
      from !== null && to !== null
        ? [
            where("timestamp", ">=", Timestamp.fromMillis(from)),
            where("timestamp", "<", Timestamp.fromMillis(to)),
          ]
        : [];
    setEntries([]);
    setError("");
    return onSnapshot(
      query(
        collection(db, "shops", shopId, "auditLogs"),
        ...range,
        orderBy("timestamp", "desc"),
        limit(AUDIT_LIMIT),
      ),
      (snap) =>
        setEntries(
          snap.docs.map((d) => {
            const data = d.data({ serverTimestamps: "estimate" });
            return { ...data, id: d.id, timestamp: data["timestamp"].toDate() } as AuditEntry;
          }),
        ),
      () => setError("Could not load the audit log."),
    );
  }, [shopId, from, to]);

  return { entries, error };
}
