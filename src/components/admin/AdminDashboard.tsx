import type { UserFilter } from "@/components/admin/AdminUsers";
import { SignIns } from "@/components/admin/SignIns";
import { countryName, INACTIVE_DAYS, NEW_DAYS, type Account } from "@/lib/admin";

export function AdminDashboard({
  accounts,
  onShow,
  onOpen,
}: {
  accounts: Account[];
  onShow: (filter: UserFilter) => void;
  onOpen: (id: string) => void;
}) {
  const count = (test: (a: Account) => boolean) => accounts.filter(test).length;
  const cards: { label: string; note: string; value: number; filter: UserFilter }[] = [
    {
      label: "Active users",
      note: `Opened the app in the last ${INACTIVE_DAYS} days`,
      value: count((a) => a.active),
      filter: "active",
    },
    {
      label: "Inactive users",
      note: `Not opened for ${INACTIVE_DAYS} days`,
      value: count((a) => !a.active),
      filter: "inactive",
    },
    {
      label: "New users",
      note: `Joined in the last ${NEW_DAYS} days`,
      value: count((a) => a.isNew),
      filter: "new",
    },
    {
      label: "Subscription",
      note: "On a paid plan",
      value: count((a) => a.shop.plan === "subscription"),
      filter: "subscription",
    },
    {
      label: "Free",
      note: "On the free plan",
      value: count((a) => a.shop.plan === "free"),
      filter: "free",
    },
  ];

  const byCountry = new Map<string, number>();
  for (const { activity } of accounts)
    byCountry.set(activity.country, (byCountry.get(activity.country) ?? 0) + 1);
  const countries = [...byCountry].sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-foreground">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          {accounts.length} shop owners · {accounts.reduce((s, a) => s + a.workers.length, 0)}{" "}
          workers
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {cards.map((c) => (
          <button
            key={c.label}
            onClick={() => onShow(c.filter)}
            className="rounded-2xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/50 hover:bg-accent"
          >
            <p className="text-sm font-semibold text-foreground">{c.label}</p>
            <p className="mt-2 text-3xl font-black text-foreground">{c.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{c.note}</p>
          </button>
        ))}
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-bold text-foreground">Countries</h2>
        <p className="text-xs text-muted-foreground">Estimated from each device's time zone</p>
        {countries.length === 0 && (
          <p className="mt-3 text-sm text-muted-foreground">No users yet.</p>
        )}
        <ul className="mt-4 space-y-3">
          {countries.map(([code, n]) => (
            <li key={code}>
              <div className="flex justify-between text-sm text-foreground">
                <span>{countryName(code)}</span>
                <span className="font-bold">{n}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(n / accounts.length) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <SignIns accounts={accounts} onOpen={onOpen} />
    </div>
  );
}
