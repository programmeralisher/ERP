import * as React from "react";
import type { AdminTheme } from "@/components/admin/AdminPortal";
import { Card } from "@/components/admin/AdminUserPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  deleteAccount,
  fmtSeen,
  matches,
  restoreAccount,
  type Account,
  type Accounts,
} from "@/lib/admin";
import { changePassword } from "@/lib/auth";
import { run } from "@/lib/run";
import { ArchiveRestore, Trash2 } from "lucide-react";

export function AdminSettings({
  accounts,
  theme,
  onTheme,
}: {
  accounts: Accounts;
  theme: AdminTheme;
  onTheme: (t: AdminTheme) => void;
}) {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-black text-foreground">Settings</h1>

      <Card title="Appearance">
        <Select value={theme} onValueChange={(v) => onTheme(v as AdminTheme)}>
          <SelectTrigger aria-label="Theme" className="h-11 sm:w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="light">White theme</SelectItem>
            <SelectItem value="dark">Dark theme</SelectItem>
          </SelectContent>
        </Select>
      </Card>

      <PasswordCard />

      <Card title="Delete users">
        <p className="text-sm text-muted-foreground">
          Locks out the owner and all their workers and hides them from the portal. Their records
          are kept, so you can restore them below.
        </p>
        <DeleteList accounts={accounts.live} />
      </Card>

      <Card title={`Restore deleted users (${accounts.deleted.length})`}>
        {accounts.deleted.length === 0 && (
          <p className="text-sm text-muted-foreground">No deleted users.</p>
        )}
        <ul className="space-y-2">
          {accounts.deleted.map((a) => (
            <Row key={a.id} account={a} note={`Deleted ${fmtSeen(a.shop.deletedAt)}`}>
              <Button
                size="sm"
                variant="outline"
                onClick={() => run(restoreAccount(a.id), `${a.owner.name} restored`)}
              >
                <ArchiveRestore className="h-4 w-4" /> Restore
              </Button>
            </Row>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function PasswordCard() {
  const empty = { current: "", next: "", again: "" };
  const [form, setForm] = React.useState(empty);
  const [busy, setBusy] = React.useState(false);
  const differs = form.again !== "" && form.next !== form.again;
  const field = (name: keyof typeof empty, placeholder: string, autoComplete: string) => (
    <Input
      type="password"
      autoComplete={autoComplete}
      placeholder={placeholder}
      value={form[name]}
      onChange={(e) => setForm({ ...form, [name]: e.target.value })}
    />
  );

  return (
    <Card title="Change admin password">
      <form
        className="space-y-3 sm:max-w-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await run(
            changePassword(form.current, form.next).then(() => setForm(empty)),
            "Password changed",
          );
          setBusy(false);
        }}
      >
        {field("current", "Current password", "current-password")}
        {field("next", "New password (at least 8 characters)", "new-password")}
        {field("again", "New password again", "new-password")}
        {differs && <p className="text-sm text-destructive">The new passwords do not match.</p>}
        <Button
          type="submit"
          disabled={busy || !form.current || !form.next || form.next !== form.again}
        >
          {busy ? "Please wait…" : "Change password"}
        </Button>
      </form>
    </Card>
  );
}

function DeleteList({ accounts }: { accounts: Account[] }) {
  const [q, setQ] = React.useState("");
  const list = accounts.filter((a) => matches(a, q));
  return (
    <>
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search name, email, shop or Shop ID"
      />
      <ul className="max-h-80 space-y-2 overflow-auto">
        {list.length === 0 && <li className="text-sm text-muted-foreground">No users here.</li>}
        {list.map((a) => (
          <Row key={a.id} account={a} note={a.owner.email}>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                if (window.confirm(`Delete ${a.owner.name} (${a.shop.name})? You can restore it.`))
                  run(deleteAccount(a.id), `${a.owner.name} deleted`);
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </Row>
        ))}
      </ul>
    </>
  );
}

function Row({
  account: { owner, shop },
  note,
  children,
}: {
  account: Account;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
      <div className="min-w-0">
        <p className="truncate font-semibold text-foreground">
          {owner.name} · {shop.name}
        </p>
        <p className="truncate text-xs text-muted-foreground">{note}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}
