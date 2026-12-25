export type Span = "today" | "week" | "month" | "year";

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** A calendar period `back` periods ago. Weeks start on Monday; `to` is exclusive. */
export function periodRange(span: Span, back: number, now = new Date()) {
  let y = now.getFullYear();
  let m = now.getMonth();
  let d = now.getDate();
  if (span === "today") {
    d -= back;
    return {
      from: +new Date(y, m, d),
      to: +new Date(y, m, d + 1),
      label: back ? day(new Date(y, m, d)) : "Today",
    };
  }
  if (span === "week") {
    d -= ((now.getDay() + 6) % 7) + back * 7;
    const start = new Date(y, m, d);
    return {
      from: +start,
      to: +new Date(y, m, d + 7),
      label: back ? `${day(start)} – ${day(new Date(y, m, d + 6))}` : "This week",
    };
  }
  if (span === "month") {
    m -= back;
    const start = new Date(y, m, 1);
    return {
      from: +start,
      to: +new Date(y, m + 1, 1),
      label: start.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    };
  }
  y -= back;
  return { from: +new Date(y, 0, 1), to: +new Date(y + 1, 0, 1), label: String(y) };
}

export const PERIOD_LABELS = {
  daily: "Daily",
  monthly: "Monthly",
  yearly: "Yearly",
  all: "All time",
  custom: "Custom range",
} as const;

export type LedgerPeriod = keyof typeof PERIOD_LABELS;

/** A "YYYY-MM-DD" date field as local midnight, `add` days later. */
const midnight = (value: string, add = 0) => {
  const [y = 0, m = 1, d = 1] = value.split("-").map(Number);
  return +new Date(y, m - 1, d + add);
};

/** Dates shown in a ledger; `to` is exclusive. An empty custom date is open-ended. */
export function ledgerPeriod(period: LedgerPeriod, first = "", last = "") {
  if (period === "custom")
    return {
      from: first ? midnight(first) : -Infinity,
      to: last ? midnight(last, 1) : Infinity,
      label: `${first ? day(new Date(midnight(first))) : "Start"} – ${last ? day(new Date(midnight(last))) : "today"}`,
    };
  if (period === "all") return { from: -Infinity, to: Infinity, label: PERIOD_LABELS.all };
  const span = period === "daily" ? "today" : period === "monthly" ? "month" : "year";
  return periodRange(span, 0);
}
