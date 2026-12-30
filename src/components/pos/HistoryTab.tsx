/** Past bills, cancellations, returns and the daily cash closing. */
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProgressive } from "@/hooks/use-progressive";
import type { Actor } from "@/lib/audit";
import type { Perms } from "@/lib/perms";
import { cashOn, lineValue, num, returnedQty, round2, round3, rs } from "@/lib/pos-logic";
import {
  METHOD_LABELS,
  cancelSale,
  closeDay,
  returnSale,
  useClosings,
  useSales,
  type Sale,
} from "@/lib/pos-store";
import type { Shop } from "@/lib/shop";
import { fmtDateTime, type Customer } from "@/lib/store";
import { Receipt } from "./Receipt";
import { Card, Empty, Field, Modal, Select } from "./shared";

const today = () => new Date().toLocaleDateString("en-CA");

export function HistoryTab({
  actor,
  perms,
  shop,
  customers,
}: {
  actor: Actor;
  perms: Perms;
  shop: Shop;
  customers: Customer[];
}) {
  const { sales, ready } = useSales(actor);
  const [search, setSearch] = React.useState("");
  const [openId, setOpenId] = React.useState("");
  const q = search.trim().toLowerCase();
  const shown = sales.filter(
    (s) =>
      !q ||
      s.no.toLowerCase().includes(q) ||
      s.customerName.toLowerCase().includes(q) ||
      s.lines.some((l) => l.name.toLowerCase().includes(q)),
  );
  const { visible, sentinel, more } = useProgressive(shown);
  const open = sales.find((s) => s.id === openId);

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-black text-foreground">History</h2>
      <CashClosing actor={actor} sales={sales} />
      <Card title="Bills from the last 90 days">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search bill number, customer or product"
          className="h-11"
        />
        {!shown.length && <Empty>{ready ? "No bills to show." : "Loading bills…"}</Empty>}
        {visible.map((s) => (
          <button
            key={s.id}
            className="flex w-full justify-between gap-2 rounded-xl border border-border px-3 py-2 text-left text-sm hover:bg-accent"
            onClick={() => setOpenId(s.id)}
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold">
                {s.no} · {s.lines.map((l) => l.name).join(", ")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {fmtDateTime(s.at)} · {s.by} · {METHOD_LABELS[s.method]}
                {s.customerName ? ` · ${s.customerName}` : ""}
                {Object.keys(s.returns).length ? " · has a return" : ""}
              </span>
            </span>
            <span
              className={
                "shrink-0 font-bold " +
                (s.status === "cancelled" ? "text-destructive line-through" : "text-foreground")
              }
            >
              {rs(s.total)}
            </span>
          </button>
        ))}
        {more && <div ref={sentinel} className="h-8" />}
      </Card>
      {open && (
        <Bill
          actor={actor}
          perms={perms}
          shop={shop.name}
          sale={open}
          phone={customers.find((c) => c.id === open.customerId)?.contact ?? ""}
          onClose={() => setOpenId("")}
        />
      )}
    </div>
  );
}

function Bill({
  actor,
  perms,
  shop,
  sale,
  phone,
  onClose,
}: {
  actor: Actor;
  perms: Perms;
  shop: string;
  sale: Sale;
  phone: string;
  onClose: () => void;
}) {
  const [returning, setReturning] = React.useState(false);
  const returned = Object.keys(sale.returns).length > 0;
  const live = sale.status === "done";

  const cancel = () => {
    const reason = window.prompt("Why is this bill cancelled?", "Made by mistake")?.trim();
    if (!reason) return;
    cancelSale(actor, sale, reason);
    toast.success(`Bill ${sale.no} cancelled`);
  };

  return (
    <Modal title={`Bill ${sale.no}`} onClose={onClose}>
      {sale.cancel && (
        <p className="text-sm font-semibold text-destructive">
          Cancelled by {sale.cancel.by}: {sale.cancel.reason}
        </p>
      )}
      {Object.values(sale.returns).map((r, i) => (
        <p key={i} className="text-sm text-muted-foreground">
          Return of {rs(r.amount)} by {r.by} on {fmtDateTime(r.at)}: {r.reason}
        </p>
      ))}
      <Receipt shop={shop} sale={sale} phone={phone} />
      {perms.cancel && live && !returning && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => setReturning(true)}>
            Return goods
          </Button>
          <Button variant="destructive" disabled={returned} onClick={cancel}>
            Cancel bill
          </Button>
        </div>
      )}
      {returning && <Return actor={actor} sale={sale} onDone={() => setReturning(false)} />}
    </Modal>
  );
}

function Return({ actor, sale, onDone }: { actor: Actor; sale: Sale; onDone: () => void }) {
  const [quantities, setQuantities] = React.useState<Record<number, string>>({});
  const [reason, setReason] = React.useState("");
  const [refund, setRefund] = React.useState<"cash" | "credit">(
    sale.customerId ? "credit" : "cash",
  );
  const picks = sale.lines.flatMap((_, i) => {
    const qty = num(quantities[i] ?? "");
    return qty ? [{ i, qty }] : [];
  });
  const value = round2(picks.reduce((s, p) => s + lineValue(sale, p.i, p.qty), 0));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!picks.length) return void toast.error("Enter how many came back.");
    const over = picks.find((p) => p.qty > round3(sale.lines[p.i]!.qty - returnedQty(sale, p.i)));
    if (over) return void toast.error(`Fewer ${sale.lines[over.i]!.name} were sold than that.`);
    if (!reason.trim()) return void toast.error("Enter the reason.");
    returnSale(actor, sale, picks, reason.trim(), refund);
    toast.success(`Return of ${rs(value)} saved`);
    onDone();
  };

  return (
    <form onSubmit={save} className="space-y-2 rounded-xl border border-border p-3">
      {sale.lines.map((l, i) => {
        const left = round3(l.qty - returnedQty(sale, i));
        if (left <= 0) return null;
        return (
          <Field key={i} label={`${l.name}: up to ${left} ${l.unit}`}>
            <Input
              value={quantities[i] ?? ""}
              inputMode="decimal"
              onChange={(e) => setQuantities((q) => ({ ...q, [i]: e.target.value }))}
              placeholder="0"
            />
          </Field>
        );
      })}
      <Field label="Reason">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {sale.customerId && (
        <Field label="Money goes back as">
          <Select value={refund} onChange={(e) => setRefund(e.target.value as "cash" | "credit")}>
            <option value="credit">Less on {sale.customerName}'s ledger</option>
            <option value="cash">Cash</option>
          </Select>
        </Field>
      )}
      <Button type="submit" className="w-full">
        Take back {rs(value)}
      </Button>
    </form>
  );
}

function CashClosing({ actor, sales }: { actor: Actor; sales: Sale[] }) {
  const closings = useClosings(actor);
  const [opening, setOpening] = React.useState("");
  const [counted, setCounted] = React.useState("");
  const date = today();
  const cash = cashOn(sales, date);
  const expected = round2((num(opening) ?? 0) + cash);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const value = num(counted);
    if (value === null) return void toast.error("Count the cash and enter it.");
    closeDay(actor, {
      date,
      opening: num(opening) ?? 0,
      expected,
      counted: value,
      difference: round2(value - expected),
    });
    toast.success("Day closed");
    setCounted("");
  };

  return (
    <Card title="Daily cash closing">
      <p className="text-sm text-muted-foreground">
        Cash from sales today, less refunds: <b className="text-foreground">{rs(cash)}</b>
      </p>
      <form onSubmit={save} className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Cash in the drawer at opening">
            <Input
              value={opening}
              inputMode="decimal"
              onChange={(e) => setOpening(e.target.value)}
            />
          </Field>
          <Field label="Cash counted now">
            <Input
              value={counted}
              inputMode="decimal"
              onChange={(e) => setCounted(e.target.value)}
            />
          </Field>
        </div>
        <p className="text-sm text-foreground">
          Should be {rs(expected)}
          {num(counted) !== null && ` · difference ${rs(round2(num(counted)! - expected))}`}
        </p>
        <Button type="submit" variant="outline" className="w-full">
          Close the day
        </Button>
      </form>
      {closings.slice(0, 7).map((c) => (
        <p key={c.id} className="border-t border-border pt-2 text-xs text-muted-foreground">
          {c.date} · counted {rs(c.counted)} · expected {rs(c.expected)} ·{" "}
          <span className={c.difference ? "font-bold text-destructive" : ""}>
            difference {rs(c.difference)}
          </span>{" "}
          · {c.by}
        </p>
      ))}
    </Card>
  );
}
