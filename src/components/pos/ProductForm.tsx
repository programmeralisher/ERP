/** Adding or changing one product. */
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Actor } from "@/lib/audit";
import type { Perms } from "@/lib/perms";
import { num, parseCode } from "@/lib/pos-logic";
import { addProduct, editProduct, type CostRecord, type Product } from "@/lib/pos-store";
import { Camera, Search } from "lucide-react";
import { Scanner } from "./Scanner";
import { Field, Modal } from "./shared";

/** A free public database of packaged goods. Only the barcode is sent. */
async function lookUp(code: string) {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,quantity`,
  );
  const data = await res.json();
  const p = data?.product;
  return p?.product_name
    ? [p.brands?.split(",")[0], p.product_name, p.quantity].filter(Boolean).join(" ")
    : "";
}

export function ProductForm({
  actor,
  perms,
  product,
  code,
  cost,
  onClose,
}: {
  actor: Actor;
  perms: Perms;
  /** Missing when adding. */
  product?: Product;
  /** A scanned code to start from. */
  code?: string;
  cost?: CostRecord;
  onClose: () => void;
}) {
  const [f, setF] = React.useState(() => ({
    name: product?.name ?? "",
    barcode: product?.barcode ?? code ?? "",
    category: product?.category ?? "",
    regNo: product?.regNo ?? "",
    unit: product?.unit ?? "piece",
    packName: product?.packName ?? "box",
    packSize: product?.packSize ? String(product.packSize) : "",
    packPrice: String(product?.packPrice ?? ""),
    price: String(product?.price ?? ""),
    cost: String(cost?.c ?? ""),
    low: product?.low ? String(product.low) : "",
    expiry: product?.expiry ?? "",
    opening: "",
  }));
  const [scanning, setScanning] = React.useState(false);
  const [looking, setLooking] = React.useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((now) => ({ ...now, [k]: e.target.value }));
  const canDetail = !product || perms.edit;
  const canPrice = !product || perms.price;

  const find = async () => {
    if (!f.barcode.trim()) return void toast.error("Scan or type a barcode first.");
    setLooking(true);
    try {
      const name = await lookUp(f.barcode.trim());
      if (name) setF((now) => ({ ...now, name }));
      else toast.info("Not found online. Enter the details yourself.");
    } catch {
      toast.error("The lookup needs an internet connection.");
    }
    setLooking(false);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return void toast.error("Enter the product name.");
    const fields = ["price", "packPrice", "packSize", "cost", "low", "opening"] as const;
    if (fields.some((k) => f[k].trim() && num(f[k]) === null))
      return void toast.error("Numbers can only contain digits, commas and one decimal point.");
    const barcode = f.barcode.trim();
    const input = {
      name: f.name.trim(),
      barcode,
      category: f.category.trim(),
      regNo: f.regNo.trim(),
      unit: f.unit.trim() || "piece",
      packName: f.packName.trim() || "box",
      packSize: num(f.packSize) ?? 0,
      packPrice: num(f.packPrice),
      price: num(f.price),
      low: num(f.low) ?? 0,
      expiry: f.expiry,
    };
    const entered = perms.stock ? num(f.cost) : null;
    if (product) editProduct(actor, product, input, entered === (cost?.c ?? null) ? null : entered);
    else addProduct(actor, input, num(f.opening) ?? 0, entered);
    toast.success(product ? "Product saved" : "Product added");
    onClose();
  };

  return (
    <Modal title={product ? "Edit product" : "New product"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Barcode or QR code (optional)">
          <div className="flex gap-2">
            <Input value={f.barcode} onChange={set("barcode")} disabled={!canDetail} />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Scan the barcode"
              disabled={!canDetail}
              onClick={() => setScanning(true)}
            >
              <Camera className="h-4 w-4" />
            </Button>
            <Button type="button" variant="outline" disabled={!canDetail || looking} onClick={find}>
              <Search className="h-4 w-4" /> {looking ? "…" : "Find name"}
            </Button>
          </div>
        </Field>
        <Field label="Name">
          <Input value={f.name} onChange={set("name")} disabled={!canDetail} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Input value={f.category} onChange={set("category")} disabled={!canDetail} />
          </Field>
          <Field label="Reg no">
            <Input value={f.regNo} onChange={set("regNo")} disabled={!canDetail} />
          </Field>
          <Field label="Sold by (piece, strip, kg)">
            <Input value={f.unit} onChange={set("unit")} disabled={!canDetail} />
          </Field>
          <Field label="Price per unit (Rs)">
            <Input
              value={f.price}
              inputMode="decimal"
              onChange={set("price")}
              disabled={!canPrice}
            />
          </Field>
          <Field label="Pack name">
            <Input value={f.packName} onChange={set("packName")} disabled={!canDetail} />
          </Field>
          <Field label="Units in one pack">
            <Input
              value={f.packSize}
              inputMode="decimal"
              onChange={set("packSize")}
              disabled={!canDetail}
            />
          </Field>
          <Field label="Price per pack (optional)">
            <Input
              value={f.packPrice}
              inputMode="decimal"
              onChange={set("packPrice")}
              disabled={!canPrice}
            />
          </Field>
          {perms.stock && (
            <Field label="Cost per unit (Rs)">
              <Input value={f.cost} inputMode="decimal" onChange={set("cost")} />
            </Field>
          )}
          <Field label="Warn when stock reaches">
            <Input value={f.low} inputMode="decimal" onChange={set("low")} disabled={!canDetail} />
          </Field>
          <Field label="Expiry date">
            <Input type="date" value={f.expiry} onChange={set("expiry")} disabled={!canDetail} />
          </Field>
          {!product && (
            <Field label="Stock on the shelf now">
              <Input value={f.opening} inputMode="decimal" onChange={set("opening")} />
            </Field>
          )}
        </div>
        <Button type="submit" className="w-full">
          Save
        </Button>
      </form>
      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onCode={(raw) => {
            const { code: found, expiry } = parseCode(raw);
            setF((now) => ({ ...now, barcode: found, expiry: expiry || now.expiry }));
            setScanning(false);
          }}
        />
      )}
    </Modal>
  );
}
