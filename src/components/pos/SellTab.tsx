/** Billing: find or scan products, take payment, give a receipt. */
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Actor } from "@/lib/audit";
import type { Perms } from "@/lib/perms";
import { num, parseCode, round2, round3, rs, totals } from "@/lib/pos-logic";
import { METHOD_LABELS, completeSale, type Method, type Product, type Sale } from "@/lib/pos-store";
import type { Shop } from "@/lib/shop";
import type { Customer } from "@/lib/store";
import { Camera, Pause, Trash2 } from "lucide-react";
import { emptyCart, readCart, readHeld, saveCart, saveHeld, type CartItem } from "./cart";
import { Receipt } from "./Receipt";
import { Scanner } from "./Scanner";
import { Card, Empty, Field, Modal, Select, matches } from "./shared";

const unitPrice = (p: Product, pack: boolean) =>
  pack ? (p.packPrice ?? (p.price === null ? null : round2(p.price * p.packSize))) : p.price;

export function SellTab({
  actor,
  perms,
  shop,
  products,
  customers,
  onNewProduct,
}: {
  actor: Actor;
  perms: Perms;
  shop: Shop;
  products: Product[];
  customers: Customer[];
  onNewProduct: (code: string) => void;
}) {
  const [cart, setCart] = React.useState(() => readCart(actor.uid));
  React.useEffect(() => saveCart(actor.uid, cart), [actor.uid, cart]);
  const [search, setSearch] = React.useState("");
  const [unknown, setUnknown] = React.useState("");
  const [scanning, setScanning] = React.useState(false);
  const [method, setMethod] = React.useState<Method>("cash");
  const [received, setReceived] = React.useState("");
  const [customerName, setCustomerName] = React.useState("");
  const [paidNow, setPaidNow] = React.useState("");
  const [done, setDone] = React.useState<{ sale: Sale; phone: string } | null>(null);

  const byId = React.useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const lines = cart.lines.flatMap((item) => {
    const product = byId.get(item.id);
    return product ? [{ ...item, product }] : [];
  });
  const numbers = lines.map((l) => ({ qty: num(l.qty) ?? 0, price: num(l.price) ?? 0 }));
  const sums = totals(numbers, num(cart.discount) ?? 0, shop.tax);
  const found = search.trim() ? products.filter((p) => matches(p, search)).slice(0, 8) : [];

  const add = (p: Product) => {
    setSearch("");
    setUnknown("");
    setCart((c) => {
      const same = c.lines.find((l) => l.id === p.id && !l.pack);
      if (same)
        return {
          ...c,
          lines: c.lines.map((l) =>
            l === same ? { ...l, qty: String(round3((num(l.qty) ?? 0) + 1)) } : l,
          ),
        };
      return {
        ...c,
        lines: [...c.lines, { id: p.id, pack: false, qty: "1", price: String(p.price ?? "") }],
      };
    });
  };

  const scanned = (raw: string) => {
    const { code } = parseCode(raw);
    const product =
      products.find((p) => p.barcode === code) ??
      products.find((p) => p.id.slice(0, 10).toUpperCase() === code);
    if (product) {
      add(product);
      toast.success(`Added ${product.name}`);
    } else {
      setSearch("");
      setUnknown(code);
    }
  };

  // A handheld scanner types the code and presses Enter.
  const enter = (e: React.FormEvent) => {
    e.preventDefault();
    const typed = search.trim();
    if (!typed) return;
    const { code } = parseCode(typed);
    if (products.some((p) => p.barcode === code)) return scanned(typed);
    if (found.length === 1) return add(found[0]!);
    if (!found.length) scanned(typed);
  };

  const update = (item: CartItem, patch: Partial<CartItem>) =>
    setCart((c) => ({
      ...c,
      lines: c.lines.map((l) =>
        l.id === item.id && l.pack === item.pack ? { ...l, ...patch } : l,
      ),
    }));
  const remove = (item: CartItem) =>
    setCart((c) => ({
      ...c,
      lines: c.lines.filter((l) => !(l.id === item.id && l.pack === item.pack)),
    }));
  const clear = () => {
    setCart(emptyCart);
    setReceived("");
    setCustomerName("");
    setPaidNow("");
    setMethod("cash");
  };

  const hold = () => {
    const note = window.prompt("A note to find this bill by (customer, table…)", "") ?? null;
    if (note === null) return;
    saveHeld(actor.shopId, [
      ...readHeld(actor.shopId),
      { ...cart, key: String(Date.now()), note, at: new Date().toISOString() },
    ]);
    clear();
    toast.success("Bill put aside. Find it under Pending.");
  };

  const finish = () => {
    if (!lines.length) return;
    for (const [i, l] of lines.entries()) {
      if (!numbers[i]!.qty) return void toast.error(`Enter a quantity for ${l.product.name}.`);
      if (num(l.price) === null) return void toast.error(`Enter a price for ${l.product.name}.`);
    }
    if (cart.discount && num(cart.discount) === null) return void toast.error("Invalid discount.");
    let customer: { id: string; name: string } | null = null;
    if (method === "credit") {
      const name = customerName.trim();
      if (!name) return void toast.error("Choose the customer for this credit.");
      const known = customers.find((c) => c.name.toLowerCase() === name.toLowerCase());
      customer = { id: known?.id ?? "", name: known?.name ?? name };
    }
    if (method === "cash" && received && (num(received) ?? -1) < sums.total)
      return void toast.error("The money received is less than the total.");
    const short = lines.filter(
      (l, i) => numbers[i]!.qty * (l.pack ? l.product.packSize : 1) > l.product.stock,
    );
    if (
      short.length &&
      !window.confirm(
        `Not enough stock counted for ${short.map((l) => l.product.name).join(", ")}. Sell anyway?`,
      )
    )
      return;
    const sale = completeSale(actor, {
      lines: lines.map((l, i) => ({ product: l.product, pack: l.pack, ...numbers[i]! })),
      discount: num(cart.discount) ?? 0,
      taxRate: shop.tax,
      method,
      paidNow: num(paidNow) ?? 0,
      customer,
    });
    setDone({ sale, phone: customers.find((c) => c.id === sale.customerId)?.contact ?? "" });
    clear();
  };

  const change = (num(received) ?? 0) - sums.total;

  return (
    <div className="space-y-4">
      <form onSubmit={enter} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input
          autoFocus
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setUnknown("");
          }}
          placeholder="Scan, or search by name or barcode"
          className="h-12"
        />
        <Button type="button" className="h-12" onClick={() => setScanning(true)}>
          <Camera className="h-4 w-4" /> Scan
        </Button>
      </form>

      {found.length > 0 && (
        <div className="space-y-1">
          {found.map((p) => (
            <button
              key={p.id}
              className="flex w-full justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-sm hover:bg-accent"
              onClick={() => add(p)}
            >
              <span className="truncate font-semibold">{p.name}</span>
              <span className="shrink-0 text-muted-foreground">
                {p.stock} {p.unit} · {p.price === null ? "no price" : rs(p.price)}
              </span>
            </button>
          ))}
        </div>
      )}

      {unknown && (
        <Card>
          <p className="text-sm text-foreground">
            No product has the code <b className="break-all">{unknown}</b>.
          </p>
          <Button onClick={() => onNewProduct(unknown)}>Add it as a new product</Button>
        </Card>
      )}

      <Card title="Bill">
        {!lines.length && <Empty>Scan or search to add products.</Empty>}
        {lines.map((l, i) => (
          <div
            key={`${l.id}${l.pack}`}
            className="space-y-2 rounded-xl border border-border p-3 animate-in fade-in duration-200"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate font-semibold text-foreground">{l.product.name}</p>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${l.product.name}`}
                onClick={() => remove(l)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Quantity">
                <Input
                  value={l.qty}
                  inputMode="decimal"
                  onChange={(e) => update(l, { qty: e.target.value })}
                />
              </Field>
              <Field label={`Price per ${l.pack ? l.product.packName : l.product.unit}`}>
                <Input
                  value={l.price}
                  inputMode="decimal"
                  disabled={!perms.price && unitPrice(l.product, l.pack) !== null}
                  onChange={(e) => update(l, { price: e.target.value })}
                />
              </Field>
              <Field label="Amount">
                <p className="flex h-9 items-center justify-end text-sm font-bold text-foreground">
                  {rs(round2(numbers[i]!.qty * numbers[i]!.price))}
                </p>
              </Field>
            </div>
            {l.product.packSize > 1 && (
              <Select
                aria-label="Unit"
                value={l.pack ? "pack" : "unit"}
                onChange={(e) => {
                  const pack = e.target.value === "pack";
                  if (lines.some((x) => x !== l && x.id === l.id && x.pack === pack)) return;
                  update(l, { pack, price: String(unitPrice(l.product, pack) ?? "") });
                }}
              >
                <option value="unit">per {l.product.unit}</option>
                <option value="pack">
                  per {l.product.packName} of {l.product.packSize}
                </option>
              </Select>
            )}
            <p className="text-xs text-muted-foreground">
              In stock: {l.product.stock} {l.product.unit}
            </p>
          </div>
        ))}
      </Card>

      {lines.length > 0 && (
        <Card title="Payment">
          <div className="space-y-1 text-sm">
            <p className="flex justify-between">
              <span>Subtotal</span>
              <span>{rs(sums.sub)}</span>
            </p>
            {sums.tax > 0 && (
              <p className="flex justify-between">
                <span>Tax {shop.tax}%</span>
                <span>{rs(sums.tax)}</span>
              </p>
            )}
            <p className="flex justify-between text-2xl font-black text-foreground">
              <span>Total</span>
              <span>{rs(sums.total)}</span>
            </p>
          </div>
          {perms.discount && (
            <Field label="Discount (Rs)">
              <Input
                value={cart.discount}
                inputMode="decimal"
                onChange={(e) => setCart((c) => ({ ...c, discount: e.target.value }))}
              />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(METHOD_LABELS) as Method[]).map((m) => (
              <Button
                key={m}
                variant={method === m ? "default" : "outline"}
                onClick={() => setMethod(m)}
              >
                {METHOD_LABELS[m]}
              </Button>
            ))}
          </div>
          {method === "cash" && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Money received (optional)">
                <Input
                  value={received}
                  inputMode="decimal"
                  onChange={(e) => setReceived(e.target.value)}
                />
              </Field>
              <Field label="Change">
                <p className="flex h-9 items-center text-lg font-black text-foreground">
                  {received && change >= 0 ? rs(round2(change)) : "—"}
                </p>
              </Field>
            </div>
          )}
          {method === "credit" && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Customer">
                <Input
                  list="pos-customers"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Choose or type a new name"
                />
                <datalist id="pos-customers">
                  {customers.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </Field>
              <Field label="Paid now (optional)">
                <Input
                  value={paidNow}
                  inputMode="decimal"
                  onChange={(e) => setPaidNow(e.target.value)}
                />
              </Field>
            </div>
          )}
          <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-2">
            <Button variant="outline" className="h-12" onClick={hold}>
              <Pause className="h-4 w-4" /> Hold
            </Button>
            <Button
              variant="ghost"
              className="h-12"
              onClick={() => window.confirm("Clear this bill?") && clear()}
            >
              Clear
            </Button>
            <Button variant="success" className="h-12 text-base" onClick={finish}>
              Complete sale
            </Button>
          </div>
        </Card>
      )}

      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onCode={(code) => {
            setScanning(false);
            scanned(code);
          }}
        />
      )}
      {done && (
        <Modal title={`Bill ${done.sale.no} saved`} onClose={() => setDone(null)}>
          <Receipt shop={shop.name} sale={done.sale} phone={done.phone} />
          <Button className="w-full" onClick={() => setDone(null)}>
            New bill
          </Button>
        </Modal>
      )}
    </div>
  );
}
