import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtExpiry, expiryStatus, type InventoryItem } from "@/lib/pos-store";
import { useProgressive } from "@/hooks/use-progressive";
import { Plus, Trash2 } from "lucide-react";

type Props = {
  items: InventoryItem[];
  onAdd: (i: Omit<InventoryItem, "id" | "addedAt">) => void;
  onRemove: (id: string) => void;
};

const empty = { name: "", regNo: "", expiry: "", category: "", price: "" };

export function InventorySection({ items, onAdd, onRemove }: Props) {
  const [form, setForm] = React.useState(empty);
  const [error, setError] = React.useState("");
  const { visible, sentinel, more } = useProgressive(items);

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setError("");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Item name is required.");
      return;
    }
    const price = form.price.trim() === "" ? null : Number(form.price);
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setError("Enter a valid price.");
      return;
    }
    onAdd({
      name: form.name.trim(),
      regNo: form.regNo.trim(),
      expiry: form.expiry,
      category: form.category.trim(),
      price,
    });
    setForm(empty);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black text-foreground">Inventory</h2>
        <p className="text-sm text-muted-foreground">
          Add items to your inventory. Only the name is required.
        </p>
      </div>

      <form
        onSubmit={submit}
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <Input
          value={form.name}
          onChange={set("name")}
          placeholder="Name (e.g. Cerelac)"
          className="h-11 lg:col-span-2"
        />
        <Input
          value={form.regNo}
          onChange={set("regNo")}
          placeholder="Reg no (optional)"
          className="h-11"
        />
        <Input
          type="date"
          value={form.expiry}
          onChange={set("expiry")}
          aria-label="Expiry date (optional)"
          className="h-11"
        />
        <Input
          value={form.category}
          onChange={set("category")}
          placeholder="Category (optional)"
          className="h-11"
        />
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          value={form.price}
          onChange={set("price")}
          placeholder="Price Rs (optional)"
          className="h-11"
        />
        {error && <p className="text-sm text-destructive sm:col-span-2 lg:col-span-6">{error}</p>}
        <Button type="submit" className="h-11 sm:col-span-2 lg:col-span-6">
          <Plus className="h-4 w-4" />
          Add item
        </Button>
      </form>

      <div className="rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="font-bold text-foreground">Items</h3>
          <span className="text-sm text-muted-foreground">{items.length} total</span>
        </div>

        {items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No items yet. Add your first item above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">#</th>
                  <th className="px-4 py-2">Name</th>
                  <th className="px-4 py-2">Reg no</th>
                  <th className="px-4 py-2">Expiry</th>
                  <th className="px-4 py-2">Category</th>
                  <th className="px-4 py-2 text-right">Price</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {visible.map((it, i) => {
                  const st = expiryStatus(it.expiry);
                  return (
                    <tr
                      key={it.id}
                      className="border-t border-border animate-in fade-in duration-200"
                    >
                      <td className="px-4 py-3 text-muted-foreground">{items.length - i}</td>
                      <td className="px-4 py-3 font-semibold text-foreground">{it.name}</td>
                      <td className="px-4 py-3">{it.regNo || "—"}</td>
                      <td className="px-4 py-3">
                        {fmtExpiry(it.expiry)}
                        {st === "expired" && (
                          <span className="ml-2 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                            Expired
                          </span>
                        )}
                        {st === "soon" && (
                          <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
                            Expiring soon
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">{it.category || "—"}</td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {it.price === null ? "—" : `${it.price.toLocaleString("en-PK")} Rs`}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${it.name}`}
                          onClick={() => onRemove(it.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {more && <div ref={sentinel} className="h-8" />}
          </div>
        )}
      </div>
    </div>
  );
}
