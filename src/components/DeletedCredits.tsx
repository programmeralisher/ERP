/** Settings: bring back a deleted ledger. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { balanceOf, fmtDateTime, fmtMoney, type Store } from "@/lib/store";
import { ArchiveRestore } from "lucide-react";

export function DeletedCredits({ store }: { store: Store }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full justify-start">
          <ArchiveRestore className="h-4 w-4" /> Recover deleted credits
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Deleted credits</DialogTitle>
        </DialogHeader>
        <DeletedList store={store} />
      </DialogContent>
    </Dialog>
  );
}

// Only listens while the dialog is open.
function DeletedList({ store }: { store: Store }) {
  const deleted = store.useDeleted();
  if (!deleted) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (deleted.length === 0)
    return <p className="text-sm text-muted-foreground">No deleted ledgers.</p>;
  return (
    <ul className="max-h-[60vh] space-y-2 overflow-auto">
      {deleted.map((item) => {
        const { customer: c, deletedAt } = item;
        return (
          <li
            key={c.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-border p-3"
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{c.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {fmtMoney(balanceOf(c))} · deleted {fmtDateTime(deletedAt)}
              </p>
            </div>
            <Button size="sm" className="shrink-0" onClick={() => store.restoreCustomer(item)}>
              Recover
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
