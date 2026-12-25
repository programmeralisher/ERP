import { useSyncStatus } from "@/lib/sync";
import { CloudOff, RefreshCw } from "lucide-react";

/** Only shows when something is not yet on the server. */
export function SyncBadge() {
  const status = useSyncStatus();
  if (status === "synced") return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 mx-auto flex w-fit items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-lg animate-in fade-in"
    >
      {status === "offline" ? (
        <>
          <CloudOff className="h-3.5 w-3.5 text-destructive" /> Offline · saved on this device
        </>
      ) : (
        <>
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-primary" /> Syncing…
        </>
      )}
    </div>
  );
}
