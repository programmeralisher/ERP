import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProgressive } from "@/hooks/use-progressive";
import { typeOf, type CustomerType } from "@/lib/customer-type";
import { periodRange, type Span } from "@/lib/periods";
import { balanceOf, fmtMoney, type AppData, type Customer } from "@/lib/store";
import { ChevronLeft, ChevronRight, History } from "lucide-react";

type Range = "daily" | "weekly" | "monthly" | "yearly";
type Filter = "all" | CustomerType;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All Shop" },
  { id: "regular", label: "Regular Customers" },
  { id: "defaulter", label: "Defaulters" },
  { id: "star", label: "Star Customers" },
];

interface Row {
  id: string;
  name: string;
  description: string;
  amount: number;
  time: number;
}

const total = (rows: Row[], from: number, to: number) =>
  rows.reduce((s, r) => (r.time >= from && r.time < to ? s + r.amount : s), 0);

export function Dashboard({ data }: { data: AppData }) {
  const [range, setRange] = React.useState<Range>("daily");
  const [creditFilter, setCreditFilter] = React.useState<Filter>("all");
  const [recoveryFilter, setRecoveryFilter] = React.useState<Filter>("all");

  // Recalculate only when the records change.
  const { items, payments } = React.useMemo(() => {
    const items: Row[] = [];
    const payments: Row[] = [];
    for (const c of data.customers)
      for (const e of c.entries)
        (e.type === "payment" ? payments : items).push({
          id: `${c.id}:${e.id}`,
          name: c.name,
          description: e.description,
          amount: e.amount,
          time: Date.parse(e.date),
        });
    return { items, payments };
  }, [data.customers]);

  const defaulters = React.useMemo(
    () => data.customers.filter((c) => typeOf(c) === "defaulter").length,
    [data.customers],
  );

  const ofType = (filter: Filter) =>
    filter === "all" ? data.customers : data.customers.filter((c) => typeOf(c) === filter);

  const totalCredit = ofType(creditFilter).reduce((s, c) => s + balanceOf(c), 0);

  const recoveryOf = (customers: Customer[]) => {
    let paid = 0;
    let issued = 0;
    for (const c of customers)
      for (const e of c.entries)
        if (e.type === "payment") paid += e.amount;
        else issued += e.amount;
    return { paid, share: issued ? (paid / issued) * 100 : 0 };
  };
  const recovered = recoveryOf(ofType(recoveryFilter));

  const chartData = React.useMemo(() => {
    const now = new Date();
    const buckets: { label: string; start: Date; end: Date }[] = [];
    if (range === "daily") {
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now);
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - i);
        const end = new Date(d);
        end.setDate(end.getDate() + 1);
        buckets.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, start: d, end });
      }
    } else if (range === "weekly") {
      for (let i = 3; i >= 0; i--) {
        const end = new Date(now);
        end.setHours(0, 0, 0, 0);
        end.setDate(end.getDate() - i * 7 + 1);
        const start = new Date(end);
        start.setDate(start.getDate() - 7);
        buckets.push({ label: `W${4 - i}`, start, end });
      }
    } else if (range === "monthly") {
      for (let i = 5; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        buckets.push({ label: start.toLocaleString("en-GB", { month: "short" }), start, end });
      }
    } else {
      for (let i = 4; i >= 0; i--) {
        const year = now.getFullYear() - i;
        buckets.push({
          label: String(year),
          start: new Date(year, 0, 1),
          end: new Date(year + 1, 0, 1),
        });
      }
    }
    return buckets.map((b) => ({
      label: b.label,
      recovery: total(payments, +b.start, +b.end),
      credit: total(items, +b.start, +b.end),
    }));
  }, [range, items, payments]);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          accent
          label="Total credit (outstanding)"
          value={fmtMoney(totalCredit)}
          action={<FilterSelect value={creditFilter} onChange={setCreditFilter} />}
        />
        <StatCard label="Credit holders" value={String(data.customers.length)}>
          <p className="mt-1 text-sm font-semibold text-destructive">{defaulters} defaulters</p>
        </StatCard>
        <StatCard
          label="All time recovery"
          value={fmtMoney(recovered.paid)}
          action={<FilterSelect value={recoveryFilter} onChange={setRecoveryFilter} />}
        >
          <p className="mt-1 text-sm font-semibold text-success">
            {recovered.share.toFixed(1)}% of credit issued
          </p>
        </StatCard>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <PeriodCard title="Credit" rows={items} tone="text-destructive" />
        <PeriodCard title="Recovery" rows={payments} tone="text-success" accent />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-foreground">Recovery vs credit</h2>
          <Segmented
            options={["daily", "weekly", "monthly", "yearly"] as const}
            value={range}
            onChange={setRange}
          />
        </div>
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11 }} width={50} />
              <Tooltip
                contentStyle={{
                  background: "var(--color-card)",
                  border: "1px solid var(--color-border)",
                  borderRadius: 12,
                  color: "var(--color-foreground)",
                }}
                formatter={(v: number) => fmtMoney(v)}
              />
              <Bar
                dataKey="credit"
                fill="var(--color-chart-2)"
                radius={[4, 4, 0, 0]}
                name="Credit"
              />
              <Bar
                dataKey="recovery"
                fill="var(--color-chart-1)"
                radius={[4, 4, 0, 0]}
                name="Recovery"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

const cardClass = (accent?: boolean) =>
  "rounded-2xl border p-5 " +
  (accent
    ? "border-primary/30 bg-primary text-primary-foreground"
    : "border-border bg-card text-card-foreground");

function StatCard({
  label,
  value,
  accent,
  action,
  children,
}: {
  label: string;
  value: string;
  accent?: boolean;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className={cardClass(accent)}>
      <div className="flex min-h-8 items-center justify-between gap-2">
        <p className={"text-xs font-medium " + (accent ? "opacity-80" : "text-muted-foreground")}>
          {label}
        </p>
        {action}
      </div>
      <p className="mt-2 text-2xl font-black sm:text-3xl">{value}</p>
      {children}
    </div>
  );
}

function FilterSelect({ value, onChange }: { value: Filter; onChange: (f: Filter) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as Filter)}>
      <SelectTrigger
        aria-label="Customer type"
        className="h-8 w-auto shrink-0 gap-1 rounded-full bg-card text-xs font-semibold text-primary"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FILTERS.map((f) => (
          <SelectItem key={f.id} value={f.id}>
            {f.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
  accent,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  accent?: boolean;
}) {
  return (
    <div
      className={"flex gap-1 rounded-xl p-1 " + (accent ? "bg-primary-foreground/15" : "bg-muted")}
    >
      {options.map((o) => (
        <button
          key={o}
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={
            "h-8 rounded-lg px-3 text-xs font-semibold capitalize transition-colors " +
            (value === o
              ? accent
                ? "bg-primary-foreground text-primary"
                : "bg-primary text-primary-foreground"
              : "opacity-70")
          }
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** Credit given or money recovered in one day, week, month or year. */
function PeriodCard({
  title,
  rows,
  tone,
  accent,
}: {
  title: "Credit" | "Recovery";
  rows: Row[];
  tone: string;
  accent?: boolean;
}) {
  const [span, setSpan] = React.useState<Span>("today");
  const [back, setBack] = React.useState(0);
  const [open, setOpen] = React.useState(false);
  const { from, to, label } = periodRange(span, back);
  const sum = React.useMemo(() => total(rows, from, to), [rows, from, to]);
  const arrow =
    "grid h-8 w-8 place-items-center rounded-lg border border-current/30 disabled:opacity-30";

  return (
    <div className={cardClass(accent)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">{title}</h2>
        <Segmented
          accent={!!accent}
          options={["today", "week", "month", "year"] as const}
          value={span}
          onChange={(s) => {
            setSpan(s);
            setBack(0);
          }}
        />
      </div>
      {span !== "today" && (
        <div className="mt-3 flex items-center justify-center gap-4 text-sm font-medium">
          <button aria-label="Earlier" className={arrow} onClick={() => setBack(back + 1)}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-36 text-center">{label}</span>
          <button
            aria-label="Later"
            className={arrow}
            disabled={back === 0}
            onClick={() => setBack(back - 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-2xl font-black sm:text-3xl">{fmtMoney(sum)}</p>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${title} history`}
          onClick={() => setOpen(true)}
        >
          <History className="h-5 w-5" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-center">
              {title} history · {label}
            </DialogTitle>
          </DialogHeader>
          <HistoryList rows={rows} from={from} to={to} sum={sum} tone={tone} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HistoryList({
  rows,
  from,
  to,
  sum,
  tone,
}: {
  rows: Row[];
  from: number;
  to: number;
  sum: number;
  tone: string;
}) {
  const list = React.useMemo(
    () => rows.filter((r) => r.time >= from && r.time < to).sort((a, b) => b.time - a.time),
    [rows, from, to],
  );
  const { visible, sentinel, more } = useProgressive(list);
  return (
    <div className="space-y-2">
      <p className="text-center text-sm text-muted-foreground">
        {list.length} {list.length === 1 ? "entry" : "entries"} · total {fmtMoney(sum)}
      </p>
      <ul className="max-h-[60vh] space-y-2 overflow-auto">
        {visible.map((r) => (
          <li key={r.id} className="rounded-xl border border-border p-3">
            <div className="flex justify-between gap-3">
              <p className="min-w-0 truncate font-semibold text-foreground">{r.name}</p>
              <p className={"shrink-0 font-bold " + tone}>{fmtMoney(r.amount)}</p>
            </div>
            <p className="truncate text-xs text-muted-foreground">{r.description}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(r.time).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                year: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </li>
        ))}
        {more && <li ref={sentinel} className="h-8" />}
      </ul>
    </div>
  );
}
