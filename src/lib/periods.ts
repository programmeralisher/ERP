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
