/** Receiving stock, suppliers and counting the shelves. */
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Actor } from "@/lib/audit";
import { num, round2, round3, rs } from "@/lib/pos-logic";
import {
  adjustStock,
  fmtExpiry,
  owedTo,
  paySupplier,
  recordPurchase,
  setSupplierPhone,
  usePurchases,
  useSuppliers,
  type Product,
  type Supplier,
} from "@/lib/pos-store";
import { fmtDateTime } from "@/lib/store";
import { Trash2 } from "lucide-react";
import { Card, Empty, Field, Modal, ProductPicker, Select } from "./shared";

interface Draft {
  key: string;
  id: string;
  pack: boolean;
  qty: string;
  cost: string;
  expiry: string;
}

export function StockTab({ actor, products }: { actor: Actor; products: Product[] }) {
  const suppliers = useSuppliers(actor, true);
  const purchases = usePurchases(actor, true);
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-black text-foreground">Stock</h2>
      <Receive actor={actor} products={products} suppliers={suppliers} />
      <Count actor={actor} products={products} />
      <Suppliers actor={actor} suppliers={suppliers} />
      <Card title="Stock received in the last 90 days">
        {!purchases.length && <Empty>Nothing received yet.</Empty>}
        {purchases.slice(0, 50).map((p) => (
          <details key={p.id} className="rounded-xl border border-border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">
              {p.supplierName} · {rs(p.total)} · {fmtDateTime(p.at)}
            </summary>
            {p.lines.map((l, i) => (
              <p key={i} className="text-muted-foreground">
                {l.qty} × {l.name} at {rs(l.cost)}
                {l.exp ? `, expires ${fmtExpiry(l.exp)}` : ""}
              </p>
            ))}
            <p className="text-muted-foreground">
              Paid {rs(p.paid)} · by {p.by}
            </p>
          </details>
        ))}
      </Card>
    </div>
  );
}

function Receive({
  actor,
  products,
  suppliers,
}: {
  actor: Actor;
  products: Product[];
  suppliers: Supplier[];
}) {
  const [supplier, setSupplier] = React.useState("");
  const [drafts, setDrafts] = React.useState<Draft[]>([]);
  const [paid, setPaid] = React.useState("");
  const byId = React.useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const total = round2(drafts.reduce((s, d) => s + (num(d.qty) ?? 0) * (num(d.cost) ?? 0), 0));
  const update = (key: string, patch: Partial<Draft>) =>
    setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const save = () => {
    const name = supplier.trim();
    if (!name) return void toast.error("Enter the supplier's name.");
    if (paid && num(paid) === null) return void toast.error("Invalid amount paid.");
    const lines = [];
    for (const d of drafts) {
      const product = byId.get(d.id);
      if (!product) continue;
      const qty = num(d.qty);
      const cost = num(d.cost);
      if (!qty || cost === null)
        return void toast.error(`Enter quantity and cost for ${product.name}.`);
      // Stock and cost are kept per single unit.
      const factor = d.pack ? product.packSize : 1;
      lines.push({
        product,
        qty: round3(qty * factor),
        cost: cost / factor,
        expiry: d.expiry,
      });
    }
    if (!lines.length) return;
    const known = suppliers.find((s) => s.name.toLowerCase() === name.toLowerCase());
    recordPurchase(
      actor,
      { id: known?.id ?? "", name: known?.name ?? name },
      lines,
      num(paid) ?? 0,
    );
    toast.success("Stock added");
    setDrafts([]);
    setSupplier("");
    setPaid("");
  };

  return (
    <Card title="Receive stock">
      <Field label="Supplier">
        <Input
          list="pos-suppliers"
          value={supplier}
          onChange={(e) => setSupplier(e.target.value)}
          placeholder="Choose or type a new name"
        />
        <datalist id="pos-suppliers">
          {suppliers.map((s) => (
            <option key={s.id} value={s.name} />
          ))}
        </datalist>
      </Field>
      <ProductPicker
        products={products}
        onPick={(p) =>
          setDrafts((d) => [
            ...d,
            { key: String(Date.now()), id: p.id, pack: false, qty: "", cost: "", expiry: "" },
          ])
        }
      />
      {drafts.map((d) => {
        const p = byId.get(d.id);
        if (!p) return null;
        return (
          <div key={d.key} className="space-y-2 rounded-xl border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-semibold text-foreground">{p.name}</p>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${p.name}`}
                onClick={() => setDrafts((all) => all.filter((x) => x.key !== d.key))}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label="Quantity">
                <Input
                  value={d.qty}
                  inputMode="decimal"
                  onChange={(e) => update(d.key, { qty: e.target.value })}
                />
              </Field>
              <Field label="Counted in">
                <Select
                  value={d.pack ? "pack" : "unit"}
                  onChange={(e) => update(d.key, { pack: e.target.value === "pack" })}
                >
                  <option value="unit">{p.unit}</option>
                  {p.packSize > 1 && (
                    <option value="pack">
                      {p.packName} of {p.packSize}
                    </option>
                  )}
                </Select>
              </Field>
              <Field label={`Cost per ${d.pack ? p.packName : p.unit}`}>
                <Input
                  value={d.cost}
                  inputMode="decimal"
                  onChange={(e) => update(d.key, { cost: e.target.value })}
                />
              </Field>
              <Field label="Expiry (optional)">
                <Input
                  type="date"
                  value={d.expiry}
                  onChange={(e) => update(d.key, { expiry: e.target.value })}
                />
              </Field>
            </div>
          </div>
        );
      })}
      {drafts.length > 0 && (
        <>
          <p className="flex justify-between text-lg font-black text-foreground">
            <span>Total</span>
            <span>{rs(total)}</span>
          </p>
          <Field label="Paid to the supplier now">
            <Input value={paid} inputMode="decimal" onChange={(e) => setPaid(e.target.value)} />
          </Field>
          <Button className="w-full" onClick={save}>
            Save stock received
          </Button>
        </>
      )}
    </Card>
  );
}

function Count({ actor, products }: { actor: Actor; products: Product[] }) {
  const [id, setId] = React.useState("");
  const [batchId, setBatchId] = React.useState("b0");
  const [counted, setCounted] = React.useState("");
  const [reason, setReason] = React.useState("Stock count");
  const product = products.find((p) => p.id === id);
  const batches = product
    ? Object.entries(product.batches).filter(([b, v]) => b === "b0" || v.q !== 0)
    : [];

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    const value = num(counted);
    if (value === null) return void toast.error("Enter the quantity counted.");
    adjustStock(actor, product, batchId, value, reason);
    toast.success("Stock corrected");
    setId("");
    setCounted("");
  };

  return (
    <Card title="Count or correct stock">
      <ProductPicker
        products={products}
        placeholder="Which product did you count?"
        onPick={(p) => {
          setId(p.id);
          setBatchId(Object.entries(p.batches).find(([, b]) => b.q !== 0)?.[0] ?? "b0");
        }}
      />
      {product && (
        <form onSubmit={save} className="space-y-2">
          <p className="font-semibold text-foreground">
            {product.name}: {product.stock} {product.unit} on record
          </p>
          {(batches.length > 1 || (batches[0] && batches[0][0] !== "b0")) && (
            <Field label="Batch">
              <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                {!batches.some(([b]) => b === "b0") && <option value="b0">No expiry: 0</option>}
                {batches.map(([b, v]) => (
                  <option key={b} value={b}>
                    {v.exp ? `Expires ${fmtExpiry(v.exp)}` : "No expiry"}: {v.q}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Quantity on the shelf">
              <Input
                value={counted}
                inputMode="decimal"
                onChange={(e) => setCounted(e.target.value)}
              />
            </Field>
            <Field label="Reason">
              <Select value={reason} onChange={(e) => setReason(e.target.value)}>
                <option>Stock count</option>
                <option>Damaged</option>
                <option>Expired, thrown away</option>
                <option>Lost</option>
                <option>Returned to supplier</option>
              </Select>
            </Field>
          </div>
          <Button type="submit" className="w-full">
            Save count
          </Button>
        </form>
      )}
    </Card>
  );
}

function Suppliers({ actor, suppliers }: { actor: Actor; suppliers: Supplier[] }) {
  const [openId, setOpenId] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const open = suppliers.find((s) => s.id === openId);

  const pay = (e: React.FormEvent) => {
    e.preventDefault();
    const value = num(amount);
    if (!open || !value) return void toast.error("Enter the amount paid.");
    paySupplier(actor, open, value, "Payment");
    toast.success("Payment recorded");
    setAmount("");
  };

  return (
    <Card title="Suppliers">
      {!suppliers.length && <Empty>A supplier is added when you first receive stock.</Empty>}
      {suppliers.map((s) => (
        <button
          key={s.id}
          className="flex w-full justify-between gap-2 rounded-xl border border-border px-3 py-3 text-left text-sm hover:bg-accent"
          onClick={() => setOpenId(s.id)}
        >
          <span className="truncate font-semibold">{s.name}</span>
          <span className={owedTo(s) > 0 ? "font-bold text-destructive" : "text-muted-foreground"}>
            {owedTo(s) > 0 ? `You owe ${rs(owedTo(s))}` : "Nothing owed"}
          </span>
        </button>
      ))}
      {open && (
        <Modal title={open.name} onClose={() => setOpenId("")}>
          <p className="font-bold text-foreground">You owe {rs(owedTo(open))}</p>
          <Field label="Phone">
            <Input
              key={open.id}
              defaultValue={open.phone}
              inputMode="tel"
              onBlur={(e) =>
                e.target.value.trim() !== open.phone &&
                setSupplierPhone(actor, open, e.target.value.trim())
              }
            />
          </Field>
          <form onSubmit={pay} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input
              value={amount}
              inputMode="decimal"
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount paid"
            />
            <Button type="submit">Record payment</Button>
          </form>
          <div className="max-h-64 overflow-auto">
            {[...open.entries]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((e) => (
                <p key={e.id} className="border-t border-border py-2 text-sm">
                  <b>{e.type === "bill" ? "Bill" : "Paid"}</b> {rs(e.amount)} ·{" "}
                  <span className="text-muted-foreground">
                    {fmtDateTime(e.date)} · {e.by}
                  </span>
                </p>
              ))}
          </div>
        </Modal>
      )}
    </Card>
  );
}
