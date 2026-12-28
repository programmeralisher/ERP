import * as React from "react";
import { Button } from "@/components/ui/button";
import { InventorySection } from "@/components/pos/InventorySection";
import { useStored } from "@/hooks/use-stored";
import type { Actor } from "@/lib/audit";
import { useInventory } from "@/lib/pos-store";
import { ArrowLeft, Bell, Boxes, Clock, History, Package, Construction } from "lucide-react";

type PosTab = "inventory" | "stock" | "pending" | "history" | "alerts";

const nav: { id: PosTab; label: string; icon: React.ReactNode }[] = [
  { id: "inventory", label: "Inventory", icon: <Package className="h-5 w-5" /> },
  { id: "stock", label: "Stock", icon: <Boxes className="h-5 w-5" /> },
  { id: "pending", label: "Pending", icon: <Clock className="h-5 w-5" /> },
  { id: "history", label: "History", icon: <History className="h-5 w-5" /> },
  { id: "alerts", label: "Alerts", icon: <Bell className="h-5 w-5" /> },
];

export function PosScreen({
  actor,
  bell,
  onBack,
}: {
  actor: Actor;
  bell: React.ReactNode;
  onBack: () => void;
}) {
  const [tab, setTab] = useStored<PosTab>(`erp-at:${actor.uid}:pos`, "inventory");
  const inv = useInventory(actor);
  const current = nav.find((n) => n.id === tab)!;

  return (
    <div className="flex h-screen flex-col bg-background md:flex-row">
      <aside className="shrink-0 border-b border-border bg-card md:flex md:w-64 md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-2 px-4 py-3 md:py-5">
          <h1 className="text-xl font-black text-foreground">POS</h1>
          <div className="flex items-center gap-2">
            {bell}
            <Button variant="outline" size="sm" onClick={onBack}>
              <ArrowLeft className="h-4 w-4" />
              Menu
            </Button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-1 md:flex-col md:overflow-visible md:pb-0">
          {nav.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={
                "flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors " +
                (tab === n.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground")
              }
            >
              {n.icon}
              {n.label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
        <div className="mx-auto w-full max-w-5xl">
          {tab === "inventory" ? (
            <InventorySection items={inv.items} onAdd={inv.addItem} onRemove={inv.removeItem} />
          ) : (
            <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
              <Construction className="h-10 w-10 text-primary" />
              <h2 className="text-2xl font-black text-foreground">{current.label}</h2>
              <p className="text-sm text-muted-foreground">This section is coming soon.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
