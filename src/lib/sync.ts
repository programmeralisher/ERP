/** Network and upload status, and safe sign-out from a device that holds a cache. */
import * as React from "react";
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from "firebase/firestore";
import { signOut } from "./auth";
import { db } from "./firebase";
import { SYNC_PREFIX } from "./synced";
import { LAST_THEME_KEY } from "./themes";

const listeners = new Set<() => void>();

/** Call after queuing a write. */
export const notifyWrite = () => listeners.forEach((l) => l());

export type SyncStatus = "synced" | "syncing" | "offline";

export function useSyncStatus(): SyncStatus {
  const [online, setOnline] = React.useState(() => navigator.onLine);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    let latest = 0;
    const watch = () => {
      const ticket = ++latest;
      setPending(true);
      // Also covers changes left over from an earlier visit.
      waitForPendingWrites(db).then(
        () => ticket === latest && setPending(false),
        () => {},
      );
    };
    const network = () => setOnline(navigator.onLine);
    watch();
    listeners.add(watch);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      latest++;
      listeners.delete(watch);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);

  return !online ? "offline" : pending ? "syncing" : "synced";
}

const uploaded = () =>
  Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2000)),
  ]);

/** Signs out and removes the shop's records from this device. */
export async function signOutAndClear() {
  if (
    !(await uploaded()) &&
    !window.confirm("Some changes have not been uploaded yet and will be lost. Sign out anyway?")
  )
    return;
  await signOut();
  // The sign-in screens use the default theme.
  window.localStorage.removeItem(LAST_THEME_KEY);
  // The device copy is erased below, so the next login must read everything again.
  Object.keys(window.localStorage)
    .filter((k) => k.startsWith(SYNC_PREFIX))
    .forEach((k) => window.localStorage.removeItem(k));
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch {
    // Another tab is still using the cache; it is cleared when that one signs out.
  }
  // A closed database cannot be reopened, so start the app afresh.
  window.location.reload();
}
