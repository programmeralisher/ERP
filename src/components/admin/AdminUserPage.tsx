import * as React from "react";
import { AccessSwitch, StatusBadge } from "@/components/admin/AccessSwitch";
import { SignIns } from "@/components/admin/SignIns";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  countryName,
  fmtSeen,
  setPlan,
  setWorkerBlocked,
  type Account,
  type Activity,
} from "@/lib/admin";
import { resetPassword } from "@/lib/auth";
import { run } from "@/lib/run";
import { useSecretKey, type Plan } from "@/lib/shop";
import { ArrowLeft, Eye, EyeOff, Mail } from "lucide-react";

export function AdminUserPage({
  account,
  activityOf,
  onBack,
}: {
  account: Account | undefined;
  activityOf: (uid: string) => Activity;
  onBack: () => void;
}) {
  const back = (
    <Button variant="outline" size="sm" onClick={onBack}>
      <ArrowLeft className="h-4 w-4" /> Users
    </Button>
  );
  if (!account)
    return (
      <div className="space-y-4">
        {back}
        <p className="text-sm text-muted-foreground">
          This user does not exist or has been deleted. Deleted users are under Settings.
        </p>
      </div>
    );

  const { shop, owner, workers, activity } = account;
  return (
    <div className="space-y-5">
      {back}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 truncate text-2xl font-black text-foreground">{owner.name}</h1>
        <StatusBadge account={account} />
      </div>

      <Card title="Account">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Name">{owner.name}</Fact>
          <Fact label="Email (login)">{owner.email}</Fact>
          <Fact label="Last active">{fmtSeen(activity.lastActiveAt)}</Fact>
          <Fact label="Joined">{fmtSeen(owner.requestedAt)}</Fact>
          <Fact label="Country">{countryName(activity.country)}</Fact>
          <Fact label="Total workers">{workers.length}</Fact>
          <Fact label="Shop">{shop.name}</Fact>
          <Fact label="Shop ID">{shop.id}</Fact>
          <SecretKey shopId={shop.id} />
        </dl>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Access and plan">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-foreground">Can use the app</p>
            <AccessSwitch account={account} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-foreground">Plan</p>
            <Select
              value={shop.plan}
              onValueChange={(v) => run(setPlan(shop.id, v as Plan), "Plan changed")}
            >
              <SelectTrigger aria-label="Plan" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="subscription">Subscription</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Card>

        <Card title="Password">
          <p className="text-sm text-muted-foreground">
            Passwords are stored encoded and nobody can read them. If the owner forgets theirs, send
            a link to {owner.email} to choose a new one.
          </p>
          <Button
            variant="outline"
            onClick={() => run(resetPassword(owner.email), `Reset link sent to ${owner.email}`)}
          >
            <Mail className="h-4 w-4" /> Send reset link
          </Button>
        </Card>
      </div>

      <Card title={`Workers (${workers.length})`}>
        {workers.length === 0 && <p className="text-sm text-muted-foreground">No workers.</p>}
        <ul className="space-y-2">
          {workers.map((w) => (
            <li
              key={w.uid}
              className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{w.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {w.phone ? `+${w.phone}` : w.email}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Last active: {fmtSeen(activityOf(w.uid).lastActiveAt)}
                </p>
              </div>
              {w.status === "pending" ? (
                <span className="shrink-0 text-xs text-muted-foreground">
                  Waiting for the owner
                </span>
              ) : (
                <Switch
                  aria-label={`${w.name} can use the app`}
                  checked={w.status === "approved"}
                  onCheckedChange={(on) =>
                    run(
                      setWorkerBlocked(w.uid, !on),
                      `${w.name} ${on ? "activated" : "deactivated"}`,
                    )
                  }
                />
              )}
            </li>
          ))}
        </ul>
      </Card>

      <SignIns accounts={[account]} uids={[owner, ...workers].map((m) => m.uid)} />
    </div>
  );
}

function SecretKey({ shopId }: { shopId: string }) {
  const key = useSecretKey(shopId);
  const [show, setShow] = React.useState(false);
  return (
    <Fact label="Shop secret key (for adding workers)">
      <span className="flex items-center gap-2">
        {show ? key : "••••••"}
        <button
          aria-label={show ? "Hide key" : "Show key"}
          className="text-muted-foreground"
          onClick={() => setShow(!show)}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
    </Fact>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words text-foreground">{children}</dd>
    </div>
  );
}

export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-bold text-foreground">{title}</h2>
      {children}
    </section>
  );
}
