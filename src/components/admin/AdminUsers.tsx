import * as React from "react";
import { AccessSwitch, StatusBadge } from "@/components/admin/AccessSwitch";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProgressive } from "@/hooks/use-progressive";
import { fmtSeen, matches, type Account } from "@/lib/admin";
import { ChevronRight } from "lucide-react";

const FILTERS = {
  all: { label: "All users", test: () => true },
  active: { label: "Active", test: (a: Account) => a.active },
  inactive: { label: "Inactive", test: (a: Account) => !a.active },
  new: { label: "New", test: (a: Account) => a.isNew },
  deactivated: { label: "Deactivated", test: (a: Account) => a.shop.disabled },
  subscription: { label: "Subscription", test: (a: Account) => a.shop.plan === "subscription" },
  free: { label: "Free", test: (a: Account) => a.shop.plan === "free" },
};
export type UserFilter = keyof typeof FILTERS;

export function AdminUsers({
  accounts,
  filter,
  onFilter,
  onOpen,
}: {
  accounts: Account[];
  filter: UserFilter;
  onFilter: (f: UserFilter) => void;
  onOpen: (id: string) => void;
}) {
  const [q, setQ] = React.useState("");
  const list = accounts.filter((a) => FILTERS[filter].test(a) && matches(a, q));
  const { visible, sentinel, more } = useProgressive(list);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-foreground">Users</h1>
        <p className="text-sm text-muted-foreground">
          {list.length} of {accounts.length} shop owners. Open one to see their workers.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, shop or Shop ID"
          className="h-11"
        />
        <Select value={filter} onValueChange={(v) => onFilter(v as UserFilter)}>
          <SelectTrigger aria-label="Show" className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(FILTERS).map(([id, f]) => (
              <SelectItem key={id} value={id}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No users here.
        </p>
      )}
      <ul className="space-y-2">
        {visible.map((a) => (
          <li
            key={a.id}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <button
              onClick={() => onOpen(a.id)}
              className="group grid min-w-0 flex-1 gap-1 text-left lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center lg:gap-4"
            >
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-semibold text-foreground group-hover:underline">
                    {a.owner.name}
                  </span>
                  <StatusBadge account={a} />
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {a.owner.email}
                </span>
              </span>
              <span className="min-w-0 text-xs text-muted-foreground">
                <span className="block truncate">
                  {a.shop.name} · {a.workers.length} {a.workers.length === 1 ? "worker" : "workers"}{" "}
                  · {a.shop.plan === "free" ? "Free" : "Subscription"}
                </span>
                <span className="block truncate">
                  Last active: {fmtSeen(a.activity.lastActiveAt)}
                </span>
              </span>
            </button>
            <AccessSwitch account={a} />
            <ChevronRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
          </li>
        ))}
      </ul>
      {more && <div ref={sentinel} className="h-8" />}
    </div>
  );
}
