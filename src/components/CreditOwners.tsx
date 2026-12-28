/** Settings: find a credit owner, correct their details or delete their ledger. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useProgressive } from "@/hooks/use-progressive";
import { reauthenticate } from "@/lib/auth";
import { balanceOf, fmtMoney, lastPaidLabel, type Customer, type Store } from "@/lib/store";
import { Pencil, Trash2, Users } from "lucide-react";

export function CreditOwners({ store, canDelete }: { store: Store; canDelete: boolean }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full justify-start">
          <Users className="h-4 w-4" /> {canDelete ? "Edit or delete" : "Edit"} credit owners
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manage credit owners</DialogTitle>
        </DialogHeader>
        <OwnerList store={store} canDelete={canDelete} />
      </DialogContent>
    </Dialog>
  );
}

// Lives inside the dialog, so closing it forgets the search and any password.
function OwnerList({ store, canDelete }: { store: Store; canDelete: boolean }) {
  const [q, setQ] = React.useState("");
  const [active, setActive] = React.useState<{ id: string; mode: "edit" | "delete" } | null>(null);
  const search = React.useDeferredValue(q.trim().toLowerCase());
  const list = store.data.customers.filter(
    (c) => c.name.toLowerCase().includes(search) || c.contact.includes(search),
  );
  const { visible, sentinel, more } = useProgressive(list);
  const close = () => setActive(null);

  return (
    <div className="space-y-3">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or number" />
      <div className="max-h-[55vh] space-y-2 overflow-auto">
        {visible.map((c) => (
          <div key={c.id} className="rounded-xl border border-border p-3">
            {active?.id === c.id && active.mode === "edit" ? (
              <EditForm store={store} customer={c} onDone={close} />
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{c.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.contact || "No contact"} · {fmtMoney(balanceOf(c))} · {lastPaidLabel(c)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${c.name}`}
                      onClick={() => setActive({ id: c.id, mode: "edit" })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${c.name}`}
                        onClick={() => setActive({ id: c.id, mode: "delete" })}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
                {active?.id === c.id && <DeleteForm store={store} customer={c} onDone={close} />}
              </>
            )}
          </div>
        ))}
        {list.length === 0 && <p className="text-sm text-muted-foreground">No credit owners.</p>}
        {more && <div ref={sentinel} className="h-8" />}
      </div>
    </div>
  );
}

type FormProps = { store: Store; customer: Customer; onDone: () => void };

function EditForm({ store, customer, onDone }: FormProps) {
  const [name, setName] = React.useState(customer.name);
  const [contact, setContact] = React.useState(customer.contact);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        store.editCustomer(customer.id, name.trim(), contact.trim());
        onDone();
      }}
    >
      <Input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <Input
        aria-label="Contact number"
        value={contact}
        onChange={(e) => setContact(e.target.value)}
        placeholder="Contact number"
      />
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={!name.trim()}>
          Save
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function DeleteForm({ store, customer, onDone }: FormProps) {
  const [pwd, setPwd] = React.useState("");
  const [error, setError] = React.useState("");
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!(await reauthenticate(pwd))) {
          setError("Wrong password, or no internet connection.");
          return;
        }
        store.deleteCustomer(customer.id);
        onDone();
      }}
    >
      <Input
        type="password"
        autoFocus
        value={pwd}
        onChange={(e) => {
          setPwd(e.target.value);
          setError("");
        }}
        placeholder="Your password, to delete"
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="destructive" className="flex-1" disabled={!pwd}>
          Delete ledger
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
