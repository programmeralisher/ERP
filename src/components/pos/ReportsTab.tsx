/** Sales, profit and what is or is not selling. */
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Actor } from "@/lib/audit";
import { num, report, rs } from "@/lib/pos-logic";
import { METHOD_LABELS, useCosts, useSales, type Method, type Product } from "@/lib/pos-store";
import { setShopTax, type Shop } from "@/lib/shop";
import { Card, Empty, Field } from "./shared";

const PERIODS = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

export function ReportsTab({
  actor,
  shop,
  isOwner,
  products,
}: {
  actor: Actor;
  shop: Shop;
  isOwner: boolean;
  products: Product[];
}) {
  const [days, setDays] = React.useState(1);
  const { sales } = useSales(actor);
  const costs = useCosts(actor, true);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  const from = start.toISOString();
  const r = report(
    sales.filter((s) => s.at >= from),
    costs,
  );
  const sold = new Set(r.items.map((i) => i.id));
  const slow = products.filter((p) => p.stock > 0 && !sold.has(p.id));

  const stats = [
    { label: "Sales", value: rs(r.sales) },
    { label: "Bills", value: String(r.bills) },
    { label: "Average bill", value: rs(r.bills ? Math.round(r.sales / r.bills) : 0) },
    { label: "Profit", value: rs(Math.round(r.profit)) },
    { label: "Returns", value: rs(r.returns) },
    { label: "Discounts", value: rs(r.discount) },
    { label: "Tax collected", value: rs(r.tax) },
    { label: "Cancelled bills", value: String(r.cancelled) },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-black text-foreground">Reports</h2>
      <div className="grid grid-cols-4 gap-2">
        {PERIODS.map((p) => (
          <Button
            key={p.days}
            variant={days === p.days ? "default" : "outline"}
            onClick={() => setDays(p.days)}
          >
            {p.label}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-card p-3">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="text-lg font-black text-foreground">{s.value}</p>
          </div>
        ))}
      </div>
      {r.uncosted > 0 && (
        <p className="text-xs text-muted-foreground">
          Profit leaves out {r.uncosted} sold line(s) whose cost price is not entered.
        </p>
      )}
      <Card title="Money by payment type">
        {!r.bills && <Empty>No sales in this period.</Empty>}
        {Object.entries(r.byMethod).map(([m, value]) => (
          <p key={m} className="flex justify-between text-sm">
            <span>{METHOD_LABELS[m as Method]}</span>
            <span className="font-bold">{rs(value)}</span>
          </p>
        ))}
      </Card>
      <Card title="Best sellers">
        {!r.items.length && <Empty>No sales in this period.</Empty>}
        {r.items.slice(0, 10).map((i) => (
          <p key={i.id} className="flex justify-between gap-2 text-sm">
            <span className="truncate">
              {i.name} <span className="text-muted-foreground">× {i.qty}</span>
            </span>
            <span className="shrink-0 font-bold">{rs(i.value)}</span>
          </p>
        ))}
      </Card>
      <Card title={`In stock but not sold (${slow.length})`}>
        {!slow.length && <Empty>Everything in stock has sold.</Empty>}
        {slow.slice(0, 20).map((p) => (
          <p key={p.id} className="flex justify-between gap-2 text-sm">
            <span className="truncate">{p.name}</span>
            <span className="shrink-0 text-muted-foreground">
              {p.stock} {p.unit}
            </span>
          </p>
        ))}
      </Card>
      {isOwner && <Tax shop={shop} />}
    </div>
  );
}

function Tax({ shop }: { shop: Shop }) {
  const [rate, setRate] = React.useState(String(shop.tax || ""));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const value = rate.trim() ? num(rate) : 0;
    if (value === null || value > 100) return void toast.error("Enter a rate from 0 to 100.");
    setShopTax(shop.id, value).then(
      () => toast.success("Tax rate saved"),
      () => toast.error("The tax rate was not saved."),
    );
  };
  return (
    <Card title="Tax on bills">
      <form onSubmit={save} className="space-y-2">
        <Field label="Rate (%), added to every bill. Leave empty for none.">
          <Input value={rate} inputMode="decimal" onChange={(e) => setRate(e.target.value)} />
        </Field>
        <Button type="submit" variant="outline" className="w-full">
          Save rate
        </Button>
      </form>
    </Card>
  );
}
