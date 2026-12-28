import * as React from "react";
import { Button } from "@/components/ui/button";
import { ShopLogo } from "@/components/ShopLogo";
import { Banknote, LogOut, ShoppingCart, Users } from "lucide-react";

export type Section = "pos" | "credit" | "users" | "notifications";

const items: { id: Section; title: string; desc: string; icon: React.ReactNode }[] = [
  {
    id: "pos",
    title: "POS",
    desc: "Sales and billing at the counter",
    icon: <ShoppingCart className="h-10 w-10" />,
  },
  {
    id: "credit",
    title: "Credit Management",
    desc: "Customer khatta, payments and reports",
    icon: <Banknote className="h-10 w-10" />,
  },
  {
    id: "users",
    title: "Manage Users",
    desc: "Approvals, access and audit log",
    icon: <Users className="h-10 w-10" />,
  },
];

export function HubScreen({
  shopId,
  name,
  userName,
  isOwner,
  bell,
  onOpen,
  onSignOut,
}: {
  bell: React.ReactNode;
  shopId: string;
  name: string;
  userName: string;
  isOwner: boolean;
  onOpen: (s: Section) => void;
  onSignOut: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col bg-gradient-to-b from-secondary to-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ShopLogo shopId={shopId} className="h-12 w-12" />
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Welcome, {userName}</p>
            <h1 className="truncate text-2xl font-black text-foreground sm:text-3xl">{name}</h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {bell}
          <Button variant="outline" onClick={onSignOut}>
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </div>

      <div className="mx-auto mt-8 grid w-full max-w-4xl flex-1 content-center gap-5 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
        {items
          .filter((it) => isOwner || it.id !== "users")
          .map((it) => (
            <button
              key={it.id}
              onClick={() => onOpen(it.id)}
              className="group flex min-h-48 flex-col items-center justify-center gap-4 rounded-3xl border border-border bg-card p-8 text-center shadow-md transition-all duration-200 hover:-translate-y-2 hover:border-primary hover:shadow-2xl focus-visible:-translate-y-2 focus-visible:border-primary focus-visible:outline-none active:scale-95"
            >
              <span className="grid h-20 w-20 place-items-center rounded-2xl bg-secondary text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                {it.icon}
              </span>
              <span className="text-xl font-black text-foreground">{it.title}</span>
              <span className="text-sm text-muted-foreground">{it.desc}</span>
            </button>
          ))}
      </div>
    </main>
  );
}
