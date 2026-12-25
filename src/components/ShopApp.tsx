import * as React from "react";
import { CreditsScreen } from "@/components/CreditsScreen";
import { Dashboard } from "@/components/Dashboard";
import { HubScreen, type Section } from "@/components/HubScreen";
import { LedgerScreen } from "@/components/LedgerScreen";
import { ManageUsers } from "@/components/ManageUsers";
import { MessagesScreen } from "@/components/MessagesScreen";
import { PosScreen } from "@/components/PosScreen";
import { ReportsScreen } from "@/components/ReportsScreen";
import { SettingsScreen } from "@/components/SettingsScreen";
import { SyncBadge } from "@/components/SyncBadge";
import { Button } from "@/components/ui/button";
import { useStored } from "@/hooks/use-stored";
import { setBrandName } from "@/lib/brand";
import { useShop, type Member } from "@/lib/shop";
import { useAppStore } from "@/lib/store";
import { ArrowLeft, BarChart3, MessageCircle, Settings, Stethoscope, Wallet } from "lucide-react";

type Tab = "dashboard" | "credits" | "reports" | "messages" | "settings";

/** The app itself. Only rendered for an approved member. */
export function ShopApp({ member, onSignOut }: { member: Member; onSignOut: () => void }) {
  const actor = React.useMemo(
    () => ({ uid: member.uid, name: member.name, shopId: member.shopId }),
    [member.uid, member.name, member.shopId],
  );
  const shop = useShop(member.shopId);
  const store = useAppStore(actor, shop);
  // Reopening the app returns to the same screen. "" means the menu or the list.
  const at = `erp-at:${member.uid}`;
  const [section, setSection] = useStored<Section | "">(`${at}:section`, "");
  const [tab, setTab] = useStored<Tab>(`${at}:tab`, "dashboard");
  const [ledgerId, setLedgerId] = useStored<string>(`${at}:ledger`, "");
  const isOwner = member.role === "owner";

  // The menu and POS do not wait for the credit records.
  const loading = (
    <p className="p-10 text-center text-sm text-muted-foreground animate-pulse">Loading records…</p>
  );
  if (!shop) return loading;

  setBrandName(shop.name);

  if (section === "" || (section === "users" && !isOwner))
    return (
      <HubScreen
        name={shop.name}
        userName={member.name}
        isOwner={isOwner}
        onOpen={setSection}
        onSignOut={onSignOut}
      />
    );
  if (section === "pos")
    return (
      <>
        <SyncBadge />
        <PosScreen actor={actor} onBack={() => setSection("")} />
      </>
    );
  if (section === "users") return <ManageUsers actor={actor} onBack={() => setSection("")} />;

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "credits", label: "Credits", icon: <Wallet className="h-4 w-4" /> },
    { id: "reports", label: "Reports", icon: <BarChart3 className="h-4 w-4" /> },
    { id: "messages", label: "Send messages", icon: <MessageCircle className="h-4 w-4" /> },
    { id: "settings", label: "Setting", icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SyncBadge />
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <button
            className="flex min-w-0 items-center gap-3 text-left"
            onClick={() => {
              setTab("dashboard");
              setLedgerId("");
            }}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Stethoscope className="h-5 w-5" />
            </span>
            <h1 className="truncate text-base font-black text-foreground sm:text-lg">
              {shop.name}
            </h1>
          </button>
          <Button variant="outline" size="sm" onClick={() => setSection("")}>
            <ArrowLeft className="h-4 w-4" />
            Menu
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-5">
        {!store.ready ? (
          loading
        ) : (
          <>
            {tab === "dashboard" && (
              <div className="space-y-6">
                <Dashboard data={store.data} />
                <div className="grid gap-3">
                  {tabs.map((t) => (
                    <Button
                      key={t.id}
                      variant="outline"
                      className="h-14 w-full justify-start text-base font-semibold"
                      onClick={() => setTab(t.id)}
                    >
                      {t.icon}
                      {t.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {tab === "credits" &&
              (store.data.customers.some((c) => c.id === ledgerId) ? (
                <LedgerScreen store={store} customerId={ledgerId} onBack={() => setLedgerId("")} />
              ) : (
                <CreditsScreen store={store} onOpen={(c) => setLedgerId(c.id)} />
              ))}

            {tab === "reports" && <ReportsScreen store={store} />}
            {tab === "messages" && <MessagesScreen store={store} />}
            {tab === "settings" && (
              <SettingsScreen
                store={store}
                historyOf={isOwner ? member.shopId : null}
                onSignOut={onSignOut}
              />
            )}
          </>
        )}
      </main>

      <nav className="sticky bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur">
        <div className="mx-auto grid max-w-5xl grid-cols-5 gap-1 px-2 py-2">
          {[
            { id: "dashboard" as Tab, label: "Home", icon: <Stethoscope className="h-4 w-4" /> },
            ...tabs,
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                if (t.id !== "credits") setLedgerId("");
              }}
              className={
                "flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors " +
                (tab === t.id
                  ? "bg-secondary text-primary"
                  : "text-muted-foreground hover:bg-accent")
              }
            >
              {t.icon}
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
