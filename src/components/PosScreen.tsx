import * as React from "react";
import { Button } from "@/components/ui/button";
import { AlertsTab } from "@/components/pos/AlertsTab";
import { HistoryTab } from "@/components/pos/HistoryTab";
import { InventorySection } from "@/components/pos/InventorySection";
import { PendingTab } from "@/components/pos/PendingTab";
import { ReportsTab } from "@/components/pos/ReportsTab";
import { SellTab } from "@/components/pos/SellTab";
import { StockTab } from "@/components/pos/StockTab";
import { useStored } from "@/hooks/use-stored";
import type { Actor } from "@/lib/audit";
import { permsOf } from "@/lib/perms";
import { useProducts } from "@/lib/pos-store";
import type { Member, Shop } from "@/lib/shop";
import type { Customer } from "@/lib/store";
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Boxes,
  Clock,
  History,
  Package,
  ShoppingCart,
} from "lucide-react";

type PosTab = "sell" | "inventory" | "stock" | "pending" | "history" | "alerts" | "reports";

const nav: { id: PosTab; label: string; icon: React.ReactNode }[] = [
  { id: "sell", label: "Sell", icon: <ShoppingCart className="h-5 w-5" /> },
  { id: "inventory", label: "Inventory", icon: <Package className="h-5 w-5" /> },
  { id: "stock", label: "Stock", icon: <Boxes className="h-5 w-5" /> },
  { id: "pending", label: "Pending", icon: <Clock className="h-5 w-5" /> },
  { id: "history", label: "History", icon: <History className="h-5 w-5" /> },
  { id: "alerts", label: "Alerts", icon: <Bell className="h-5 w-5" /> },
  { id: "reports", label: "Reports", icon: <BarChart3 className="h-5 w-5" /> },
];

export function PosScreen({
  actor,
  member,
  shop,
  customers,
  bell,
  onBack,
}: {
  actor: Actor;
  member: Member;
  shop: Shop;
  customers: Customer[];
  bell: React.ReactNode;
  onBack: () => void;
}) {
  const [stored, setTab] = useStored<PosTab>(`erp-at:${actor.uid}:pos`, "sell");
  const perms = permsOf(member);
  const { products, ready } = useProducts(actor);
  // A code scanned at the counter that no product has yet.
  const [newCode, setNewCode] = React.useState("");
  const tabs = nav.filter(
    (n) => (n.id !== "stock" || perms.stock) && (n.id !== "reports" || perms.reports),
  );
  const tab = tabs.some((n) => n.id === stored) ? stored : "sell";

  return (
    <div className="flex h-screen flex-col bg-background md:flex-row">
      <aside className="shrink-0 border-b border-border bg-card md:flex md:w-56 md:flex-col md:border-b-0 md:border-r">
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
          {tabs.map((n) => (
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

      <main className="flex-1 overflow-y-auto px-3 py-4 md:px-8 md:py-6">
        <div className="mx-auto w-full max-w-3xl">
          {!ready ? (
            <p className="p-10 text-center text-sm text-muted-foreground animate-pulse">
              Loading products…
            </p>
          ) : tab === "sell" ? (
            <SellTab
              actor={actor}
              perms={perms}
              shop={shop}
              products={products}
              customers={customers}
              onNewProduct={(code) => {
                setNewCode(code);
                setTab("inventory");
              }}
            />
          ) : tab === "inventory" ? (
            <InventorySection
              actor={actor}
              perms={perms}
              products={products}
              newCode={newCode}
              onNewDone={() => setNewCode("")}
            />
          ) : tab === "stock" ? (
            <StockTab actor={actor} products={products} />
          ) : tab === "pending" ? (
            <PendingTab actor={actor} products={products} onResume={() => setTab("sell")} />
          ) : tab === "history" ? (
            <HistoryTab actor={actor} perms={perms} shop={shop} customers={customers} />
          ) : tab === "alerts" ? (
            <AlertsTab products={products} />
          ) : (
            <ReportsTab
              actor={actor}
              shop={shop}
              isOwner={member.role === "owner"}
              products={products}
            />
          )}
        </div>
      </main>
    </div>
  );
}
