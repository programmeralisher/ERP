/** Bills put aside on this device. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import type { Actor } from "@/lib/audit";
import type { Product } from "@/lib/pos-store";
import { fmtDateTime } from "@/lib/store";
import { readCart, readHeld, saveCart, saveHeld } from "./cart";
import { Card, Empty } from "./shared";

export function PendingTab({
  actor,
  products,
  onResume,
}: {
  actor: Actor;
  products: Product[];
  onResume: () => void;
}) {
  const [held, setHeld] = React.useState(() => readHeld(actor.shopId));
  const keep = (next: typeof held) => {
    saveHeld(actor.shopId, next);
    setHeld(next);
  };
  const names = new Map(products.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-black text-foreground">Pending</h2>
      <Card title="Bills put aside on this device">
        {!held.length && <Empty>No bills are waiting.</Empty>}
        {held.map((h) => (
          <div key={h.key} className="space-y-2 rounded-xl border border-border p-3">
            <p className="font-semibold text-foreground">{h.note || "No note"}</p>
            <p className="text-xs text-muted-foreground">
              {fmtDateTime(h.at)} ·{" "}
              {h.lines.map((l) => `${l.qty} ${names.get(l.id) ?? "removed item"}`).join(", ")}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  if (
                    readCart(actor.uid).lines.length &&
                    !window.confirm("Replace the bill you are making now?")
                  )
                    return;
                  saveCart(actor.uid, { lines: h.lines, discount: h.discount });
                  keep(held.filter((x) => x.key !== h.key));
                  onResume();
                }}
              >
                Continue
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  window.confirm("Delete this bill?") && keep(held.filter((x) => x.key !== h.key))
                }
              >
                Delete
              </Button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
