/** Stock running out and dates running out. */
import { expiryStatus, fmtExpiry, type Product } from "@/lib/pos-store";
import { Card, Empty } from "./shared";

export function AlertsTab({ products }: { products: Product[] }) {
  // Items never counted have no stock to warn about.
  const low = products.filter(
    (p) => Object.keys(p.batches).length > 0 && (p.stock <= 0 || (p.low > 0 && p.stock <= p.low)),
  );
  const dated = products
    .flatMap((p) => {
      const batches = Object.values(p.batches).filter((b) => b.q > 0 && b.exp);
      // Items from before stock was counted only have the one date.
      if (!Object.keys(p.batches).length && p.expiry)
        return [{ p, exp: p.expiry, q: null as number | null }];
      return batches.map((b) => ({ p, exp: b.exp, q: b.q as number | null }));
    })
    .sort((a, b) => a.exp.localeCompare(b.exp));
  const lists = [
    { title: "Expired", rows: dated.filter((d) => expiryStatus(d.exp) === "expired") },
    { title: "Expiring within 30 days", rows: dated.filter((d) => expiryStatus(d.exp) === "soon") },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-black text-foreground">Alerts</h2>
      <Card title={`Low or out of stock (${low.length})`}>
        {!low.length && <Empty>Nothing is running low.</Empty>}
        {low.map((p) => (
          <p key={p.id} className="flex justify-between gap-2 border-t border-border pt-2 text-sm">
            <span className="truncate font-semibold">{p.name}</span>
            <span className="shrink-0 font-bold text-destructive">
              {p.stock} {p.unit} left
            </span>
          </p>
        ))}
      </Card>
      {lists.map((list) => (
        <Card key={list.title} title={`${list.title} (${list.rows.length})`}>
          {!list.rows.length && <Empty>None.</Empty>}
          {list.rows.map((row, i) => (
            <p key={i} className="flex justify-between gap-2 border-t border-border pt-2 text-sm">
              <span className="truncate font-semibold">
                {row.p.name}
                {row.q === null ? "" : ` (${row.q} ${row.p.unit})`}
              </span>
              <span className="shrink-0 text-destructive">{fmtExpiry(row.exp)}</span>
            </p>
          ))}
        </Card>
      ))}
    </div>
  );
}
