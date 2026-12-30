/** Owner only: requests, workers, secret key, import and audit log. */
import * as React from "react";
import { toast } from "sonner";
import { run } from "@/lib/run";
import { AuditLog } from "@/components/AuditLog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Actor } from "@/lib/audit";
import { findLocalRecords, importRecords, type LocalRecords } from "@/lib/import-local";
import {
  changeShopCode,
  removeMember,
  renameMember,
  resetWorkerLogin,
  setMemberPerm,
  setMemberStatus,
  updateSecretKey,
  useMembers,
  useSecretKey,
  type Member,
  type Shop,
} from "@/lib/shop";
import { errorMessage } from "@/lib/auth";
import { PERMS } from "@/lib/perms";
import { ArrowLeft, Check, Eye, EyeOff, Pencil, X } from "lucide-react";

export function ManageUsers({
  actor,
  shop,
  bell,
  onBack,
}: {
  actor: Actor;
  shop: Shop;
  bell: React.ReactNode;
  onBack: () => void;
}) {
  const members = useMembers(actor.shopId);
  const workers = members.filter((m) => m.role === "worker");
  const pending = workers.filter((m) => m.status === "pending");
  const others = workers.filter((m) => m.status !== "pending");

  return (
    <main className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-black text-foreground">Manage Users</h1>
          <div className="flex items-center gap-2">
            {bell}
            <Button variant="outline" size="sm" onClick={onBack}>
              <ArrowLeft className="h-4 w-4" /> Menu
            </Button>
          </div>
        </div>

        <ShopAccess shop={shop} />

        <Card title={`Pending requests (${pending.length})`}>
          {pending.length === 0 && <Empty>No one is waiting.</Empty>}
          {pending.map((m) => (
            <Row key={m.uid} member={m}>
              <Button
                size="sm"
                variant="success"
                onClick={() => run(setMemberStatus(m.uid, "approved"), `${m.name} approved`)}
              >
                <Check className="h-4 w-4" /> Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => run(removeMember(m.uid))}>
                <X className="h-4 w-4" /> Reject
              </Button>
            </Row>
          ))}
        </Card>

        <Card title={`Workers (${others.length})`}>
          {others.length === 0 && <Empty>No workers yet.</Empty>}
          {others.map((m) => (
            <div key={m.uid} className="space-y-1">
              <Worker member={m} />
              <details className="rounded-xl border border-border px-3 py-2 text-sm">
                <summary className="cursor-pointer font-semibold text-foreground">
                  What {m.name} may do in the POS
                </summary>
                <p className="py-1 text-xs text-muted-foreground">
                  Every worker can sell and add new products.
                </p>
                {PERMS.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 py-1">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={m.perms[p.id] === true}
                      onChange={(e) => run(setMemberPerm(m.uid, p.id, e.target.checked))}
                    />
                    {p.label}
                  </label>
                ))}
              </details>
            </div>
          ))}
        </Card>

        <ImportCard actor={actor} />
        <AuditLog shopId={actor.shopId} userId={actor.uid} members={members} />
      </div>
    </main>
  );
}

function ShopAccess({ shop }: { shop: Shop }) {
  const shopId = shop.id;
  const [code, setCode] = React.useState("");
  const key = useSecretKey(shopId);
  const [show, setShow] = React.useState(false);
  const [next, setNext] = React.useState("");

  return (
    <Card title="Invite workers">
      <p className="text-sm text-muted-foreground">
        A worker chooses “Join as worker” and enters their phone number, this Shop ID and the secret
        key. Do not share your own password.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border p-3">
          <p className="text-xs text-muted-foreground">Shop ID</p>
          <p className="font-mono text-lg font-black tracking-widest break-all text-foreground">
            {shop.code || shopId}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border p-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Secret key</p>
            <p className="truncate font-mono text-lg font-black text-foreground">
              {show ? key : "••••••"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={show ? "Hide key" : "Show key"}
            onClick={() => setShow((s) => !s)}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
        </div>
      </div>
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await changeShopCode(shop, code);
            setCode("");
            toast.success("Shop ID changed");
          } catch (err) {
            toast.error(errorMessage(err, "The Shop ID was not changed."));
          }
        }}
      >
        <Input
          value={code}
          maxLength={20}
          autoCapitalize="characters"
          onChange={(e) => setCode(e.target.value)}
          placeholder="New Shop ID, e.g. MASHALLAH1"
        />
        <Button type="submit" disabled={!code.trim()}>
          Change ID
        </Button>
      </form>
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            updateSecretKey(shopId, next).then(() => setNext("")),
            "Secret key changed",
          );
        }}
      >
        <Input
          type="password"
          autoComplete="off"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          placeholder="New secret key"
        />
        <Button type="submit" disabled={!next.trim()}>
          Change key
        </Button>
      </form>
    </Card>
  );
}

function Worker({ member }: { member: Member }) {
  const [name, setName] = React.useState<string | null>(null);
  const blocked = member.status === "blocked";

  if (name !== null)
    return (
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) run(renameMember(member.uid, name));
          setName(null);
        }}
      >
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit">Save</Button>
        <Button type="button" variant="ghost" onClick={() => setName(null)}>
          Cancel
        </Button>
      </form>
    );

  return (
    <Row member={member}>
      <Button size="sm" variant="ghost" onClick={() => setName(member.name)}>
        <Pencil className="h-4 w-4" /> Rename
      </Button>
      <Button
        size="sm"
        variant={blocked ? "success" : "outline"}
        onClick={() => run(setMemberStatus(member.uid, blocked ? "approved" : "blocked"))}
      >
        {blocked ? "Unblock" : "Block"}
      </Button>
      {member.phone && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (
              window.confirm(
                `Reset ${member.name}'s password? They sign up again with the same number and a new password, and you approve them again.`,
              )
            )
              run(resetWorkerLogin(member), "Password reset. Ask them to sign up again.");
          }}
        >
          Reset password
        </Button>
      )}
      <Button
        size="sm"
        variant="destructive"
        onClick={() => {
          if (window.confirm(`Remove ${member.name} from this shop?`))
            run(removeMember(member.uid));
        }}
      >
        Remove
      </Button>
    </Row>
  );
}

function Row({ member, children }: { member: Member; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
      <div className="min-w-0">
        <p className="truncate font-semibold text-foreground">
          {member.name}
          {member.status === "blocked" && (
            <span className="ml-2 text-xs font-semibold text-destructive">Blocked</span>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {member.phone ? `+${member.phone}` : member.email}
          {member.requestedAt && ` · asked ${member.requestedAt.toLocaleString("en-GB")}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function ImportCard({ actor }: { actor: Actor }) {
  const [sources] = React.useState<LocalRecords[]>(findLocalRecords);
  const [busy, setBusy] = React.useState("");
  if (!sources.length) return null;

  const start = async (r: LocalRecords) => {
    if (!window.confirm(`Copy "${r.label}" into this shop?`)) return;
    setBusy(r.id);
    await run(
      importRecords(actor, r).then((n) =>
        toast.success(`Added ${n.customers} ledgers and ${n.inventory} inventory items`),
      ),
    );
    setBusy("");
  };

  return (
    <Card title="Records saved on this device">
      <p className="text-sm text-muted-foreground">
        Saved by the earlier version of the app. Copying them adds only what the shop does not have,
        and leaves the originals here.
      </p>
      {sources.map((r) => (
        <div
          key={r.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
        >
          <div className="min-w-0">
            <p className="truncate font-semibold text-foreground">{r.label}</p>
            <p className="text-xs text-muted-foreground">
              {r.customers.length} ledgers · {r.inventory.length} inventory items
            </p>
          </div>
          <Button size="sm" disabled={!!busy} onClick={() => start(r)}>
            {busy === r.id ? "Copying…" : "Copy to shop"}
          </Button>
        </div>
      ))}
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-base font-bold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
