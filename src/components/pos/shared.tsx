import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Product } from "@/lib/pos-store";
import { rs } from "@/lib/pos-logic";
import { X } from "lucide-react";

export function Card({
  title,
  aside,
  children,
}: {
  title?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      {(title || aside) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-foreground">{title}</h3>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>
);

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-semibold text-muted-foreground">
      <span>{label}</span>
      {children}
    </label>
  );
}

export const Select = ({ className = "", ...props }: React.ComponentProps<"select">) => (
  <select
    {...props}
    className={
      "h-11 w-full rounded-md border border-input bg-card px-2 text-sm font-normal text-foreground " +
      className
    }
  />
);

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3"
    >
      <div className="my-4 w-full max-w-lg space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-black text-foreground">{title}</h3>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function matches(p: Product, search: string) {
  const q = search.trim().toLowerCase();
  return (
    !q ||
    p.name.toLowerCase().includes(q) ||
    p.barcode.toLowerCase() === q ||
    p.category.toLowerCase().includes(q) ||
    p.regNo.toLowerCase() === q
  );
}

/** A search box that lists the matching products to choose from. */
export function ProductPicker({
  products,
  onPick,
  placeholder = "Add a product",
}: {
  products: Product[];
  onPick: (p: Product) => void;
  placeholder?: string;
}) {
  const [search, setSearch] = React.useState("");
  const found = search.trim() ? products.filter((p) => matches(p, search)).slice(0, 8) : [];
  return (
    <div className="space-y-1">
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={placeholder}
        className="h-11"
      />
      {found.map((p) => (
        <button
          key={p.id}
          type="button"
          className="flex w-full justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-accent"
          onClick={() => {
            onPick(p);
            setSearch("");
          }}
        >
          <span className="truncate font-semibold">{p.name}</span>
          <span className="shrink-0 text-muted-foreground">
            {p.stock} {p.unit} · {p.price === null ? "no price" : rs(p.price)}
          </span>
        </button>
      ))}
    </div>
  );
}
