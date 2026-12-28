import * as React from "react";
import { Input } from "@/components/ui/input";
import { AUDIT_LIMIT, useAuditLog } from "@/lib/audit";
import type { Member } from "@/lib/shop";

type Period = "all" | "day" | "month" | "year";

const pad = (n: number) => String(n).padStart(2, "0");
const selectClass = "h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground";

/** Start and end (exclusive) of the chosen period, in local time. */
function rangeOf(period: Period, value: string): [number | null, number | null] {
  const [y = 0, m = 1, d = 1] = value.split("-").map(Number);
  if (period === "all" || !y) return [null, null];
  const start = new Date(y, period === "year" ? 0 : m - 1, period === "day" ? d : 1);
  const end = new Date(start);
  if (period === "day") end.setDate(end.getDate() + 1);
  else if (period === "month") end.setMonth(end.getMonth() + 1);
  else end.setFullYear(end.getFullYear() + 1);
  return [start.getTime(), end.getTime()];
}

export function AuditLog({
  shopId,
  userId: viewer,
  members,
}: {
  shopId: string;
  userId: string;
  members: Member[];
}) {
  const now = new Date();
  const today = {
    day: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    month: `${now.getFullYear()}-${pad(now.getMonth() + 1)}`,
    year: String(now.getFullYear()),
    all: "",
  };
  const [period, setPeriod] = React.useState<Period>("all");
  const [value, setValue] = React.useState("");
  const [userId, setUserId] = React.useState("");
  const [section, setSection] = React.useState("");
  const [from, to] = rangeOf(period, value);
  const { entries, error } = useAuditLog(shopId, viewer, from, to);
  const shown = entries.filter(
    (e) => (!userId || e.userId === userId) && (!section || e.section === section),
  );
  // Include people who have since been removed.
  const people = new Map<string, string>([
    ...entries.map((e) => [e.userId, e.userName] as const),
    ...members.map((m) => [m.uid, m.name] as const),
  ]);

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-base font-bold text-foreground">Audit log</h2>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Period"
          className={selectClass}
          value={period}
          onChange={(e) => {
            const p = e.target.value as Period;
            setPeriod(p);
            setValue(today[p]);
          }}
        >
          <option value="all">All time</option>
          <option value="day">Day</option>
          <option value="month">Month</option>
          <option value="year">Year</option>
        </select>
        {period !== "all" && (
          <Input
            aria-label={`Choose ${period}`}
            type={period === "day" ? "date" : period === "month" ? "month" : "number"}
            className="h-9 w-44"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
        <select
          aria-label="User"
          className={selectClass}
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
        >
          <option value="">All users</option>
          {[...people].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Section"
          className={selectClass}
          value={section}
          onChange={(e) => setSection(e.target.value)}
        >
          <option value="">Credit and POS</option>
          <option value="Credit">Credit</option>
          <option value="POS">POS</option>
        </select>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!error && shown.length === 0 && (
        <p className="text-sm text-muted-foreground">No entries for this selection.</p>
      )}
      <ul className="max-h-[28rem] space-y-2 overflow-auto">
        {shown.map((e) => (
          <li key={e.id} className="rounded-xl border border-border p-3">
            <p className="text-sm text-foreground">
              <strong>{e.userName}</strong> {e.action} in {e.section}: {e.details}
            </p>
            <p className="text-xs text-muted-foreground">{e.timestamp.toLocaleString("en-GB")}</p>
          </li>
        ))}
      </ul>
      {entries.length === AUDIT_LIMIT && (
        <p className="text-xs text-muted-foreground">
          Showing the newest {AUDIT_LIMIT} entries. Pick a day or month to see older ones.
        </p>
      )}
    </section>
  );
}
