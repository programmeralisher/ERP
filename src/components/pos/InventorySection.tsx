/** The product list: search, add, edit, import and labels. */
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProgressive } from "@/hooks/use-progressive";
import type { Actor } from "@/lib/audit";
import type { Perms } from "@/lib/perms";
import { parseTable, rs, toImportRows } from "@/lib/pos-logic";
import {
  expiryStatus,
  fmtExpiry,
  importProducts,
  nextExpiry,
  removeProduct,
  useCosts,
  type Product,
} from "@/lib/pos-store";
import { printLabels } from "@/lib/print";
import { Pencil, Plus, Tag, Trash2, Upload } from "lucide-react";
import { ProductForm } from "./ProductForm";
import { Empty, Modal, Select, matches } from "./shared";

export function InventorySection({
  actor,
  perms,
  products,
  newCode,
  onNewDone,
}: {
  actor: Actor;
  perms: Perms;
  products: Product[];
  /** An unknown code scanned at the counter. */
  newCode: string;
  onNewDone: () => void;
}) {
  const costs = useCosts(actor, perms.stock || perms.reports);
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [editing, setEditing] = React.useState<Product | "new" | null>(newCode ? "new" : null);
  const [importing, setImporting] = React.useState(false);
  const [chosen, setChosen] = React.useState<string[]>([]);
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))].sort();
  const shown = products.filter(
    (p) => matches(p, search) && (!category || p.category === category),
  );
  const { visible, sentinel, more } = useProgressive(shown);

  const close = () => {
    setEditing(null);
    onNewDone();
  };
  const labels = () => {
    const copies = Number(window.prompt("How many labels of each?", "1"));
    if (copies > 0 && copies <= 200)
      printLabels(
        products.filter((p) => chosen.includes(p.id)),
        Math.floor(copies),
      );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-black text-foreground">Inventory</h2>
        <div className="flex flex-wrap gap-2">
          {chosen.length > 0 && (
            <Button variant="outline" onClick={labels}>
              <Tag className="h-4 w-4" /> Print labels ({chosen.length})
            </Button>
          )}
          <Button variant="outline" onClick={() => setImporting(true)}>
            <Upload className="h-4 w-4" /> Import
          </Button>
          <Button onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add product
          </Button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, barcode or category"
          className="h-11"
        />
        <Select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
          {shown.length} of {products.length} products. Tick products to print barcode labels.
        </p>
        {!shown.length && <Empty>No products to show.</Empty>}
        {visible.map((p) => {
          const expiry = nextExpiry(p);
          const status = expiryStatus(expiry);
          const cost = costs.get(p.id);
          return (
            <div
              key={p.id}
              className="flex items-center gap-3 border-t border-border px-3 py-3 first:border-t-0 animate-in fade-in duration-200"
            >
              <input
                type="checkbox"
                aria-label={`Select ${p.name}`}
                checked={chosen.includes(p.id)}
                onChange={(e) =>
                  setChosen((c) => (e.target.checked ? [...c, p.id] : c.filter((x) => x !== p.id)))
                }
                className="h-4 w-4 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-foreground">{p.name}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    p.category,
                    p.barcode,
                    p.price === null ? "No price" : `${rs(p.price)} per ${p.unit}`,
                    cost && perms.reports ? `cost ${rs(cost.c)}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="text-xs">
                  <span
                    className={
                      p.low > 0 && p.stock <= p.low
                        ? "font-bold text-destructive"
                        : "text-muted-foreground"
                    }
                  >
                    Stock {p.stock} {p.unit}
                    {p.low > 0 && p.stock <= p.low ? " · low" : ""}
                  </span>
                  {expiry && (
                    <span
                      className={
                        status === "expired" || status === "soon"
                          ? "font-bold text-destructive"
                          : "text-muted-foreground"
                      }
                    >
                      {" · "}
                      {status === "expired" ? "Expired" : "Expires"} {fmtExpiry(expiry)}
                    </span>
                  )}
                </p>
              </div>
              {(perms.edit || perms.price || perms.stock) && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${p.name}`}
                  onClick={() => setEditing(p)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              {perms.edit && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${p.name}`}
                  onClick={() =>
                    window.confirm(`Remove ${p.name} from the inventory?`) &&
                    removeProduct(actor, p)
                  }
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          );
        })}
        {more && <div ref={sentinel} className="h-8" />}
      </div>

      {editing && (
        <ProductForm
          actor={actor}
          perms={perms}
          {...(editing === "new"
            ? { code: newCode }
            : {
                product: editing,
                ...(costs.get(editing.id) ? { cost: costs.get(editing.id)! } : {}),
              })}
          onClose={close}
        />
      )}
      {importing && (
        <ImportProducts
          actor={actor}
          perms={perms}
          products={products}
          onClose={() => setImporting(false)}
        />
      )}
    </div>
  );
}

function ImportProducts({
  actor,
  perms,
  products,
  onClose,
}: {
  actor: Actor;
  perms: Perms;
  products: Product[];
  onClose: () => void;
}) {
  const [text, setText] = React.useState("");
  const { rows, skipped } = React.useMemo(
    () => (text.trim() ? toImportRows(parseTable(text)) : { rows: [], skipped: [] }),
    [text],
  );
  const file = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    if (chosen) setText(await chosen.text());
  };
  const start = () => {
    const result = importProducts(actor, rows, products, perms.stock);
    toast.success(
      `Added ${result.added} products${result.skipped ? `, ${result.skipped} already there` : ""}`,
    );
    onClose();
  };
  return (
    <Modal title="Import from Excel" onClose={onClose}>
      <p className="text-sm text-muted-foreground">
        In Excel, save the sheet as CSV and choose it here, or copy the cells and paste them below.
        The first row names the columns: Name (required), Barcode, Category, Price, Cost, Stock,
        Expiry, Unit, Pack size, Low stock.
      </p>
      <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={file} className="text-sm" />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder={"Name,Barcode,Price,Stock\nPanadol,8961101,5,200"}
        className="w-full rounded-md border border-input bg-card p-2 text-xs text-foreground"
      />
      {text.trim() && (
        <p className="text-sm font-semibold text-foreground">{rows.length} rows can be added.</p>
      )}
      {skipped.slice(0, 5).map((s) => (
        <p key={s} className="text-xs text-destructive">
          {s}
        </p>
      ))}
      {skipped.length > 5 && (
        <p className="text-xs text-destructive">…and {skipped.length - 5} more.</p>
      )}
      <Button className="w-full" disabled={!rows.length} onClick={start}>
        Add {rows.length} products
      </Button>
    </Modal>
  );
}
