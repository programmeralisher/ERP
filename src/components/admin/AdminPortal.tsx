/** Portal for the people who run the service. Only rendered for an admin. */
import * as React from "react";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { AdminSettings } from "@/components/admin/AdminSettings";
import { AdminUserPage } from "@/components/admin/AdminUserPage";
import { AdminUsers, type UserFilter } from "@/components/admin/AdminUsers";
import { AppMark } from "@/components/ShopLogo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAdminPage } from "@/hooks/use-admin-page";
import { useStored } from "@/hooks/use-stored";
import { useAccounts } from "@/lib/admin";
import { adminUsername } from "@/lib/auth";
import { applyTheme, LAST_THEME_KEY } from "@/lib/themes";
import { LayoutDashboard, LogOut, Menu, Settings, Users } from "lucide-react";

export type AdminTheme = "light" | "dark";

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: Users },
  { id: "settings", label: "Settings", icon: Settings },
];

export function AdminPortal({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [page, go] = useAdminPage();
  const [theme, setTheme] = useStored<AdminTheme>("erp-theme:admin", "light");
  const [filter, setFilter] = React.useState<UserFilter>("all");
  const [menu, setMenu] = React.useState(false);
  const accounts = useAccounts();
  const [section, userId] = page.split("/");

  React.useEffect(() => {
    window.localStorage.setItem(LAST_THEME_KEY, theme);
    applyTheme(theme);
    return () => applyTheme("light");
  }, [theme]);

  const sidebar = (
    <div className="flex h-full flex-col gap-1 p-4">
      <div className="mb-6 flex items-center gap-3 px-2">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
          <AppMark className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <p className="font-black text-foreground">Admin portal</p>
          <p className="truncate text-xs text-muted-foreground">{adminUsername(email)}</p>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            aria-current={section === id ? "page" : undefined}
            onClick={() => {
              setFilter("all");
              setMenu(false);
              go(id);
            }}
            className={
              "flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition-colors " +
              (section === id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground")
            }
          >
            <Icon className="h-5 w-5" /> {label}
          </button>
        ))}
      </nav>
      <Button variant="outline" onClick={onSignOut}>
        <LogOut className="h-4 w-4" /> Sign out
      </Button>
    </div>
  );

  const content = () => {
    if (!accounts)
      return <p className="animate-pulse text-sm text-muted-foreground">Loading users…</p>;
    if (section === "settings")
      return <AdminSettings accounts={accounts} theme={theme} onTheme={setTheme} />;
    if (section === "users") {
      if (!userId)
        return (
          <AdminUsers
            accounts={accounts.live}
            filter={filter}
            onFilter={setFilter}
            onOpen={(id) => go(`users/${id}`)}
          />
        );
      const account = accounts.live.find((a) => a.id === userId);
      return (
        <AdminUserPage
          key={userId}
          account={account}
          activityOf={accounts.activityOf}
          onBack={() => go("users")}
        />
      );
    }
    return (
      <AdminDashboard
        accounts={accounts.live}
        onOpen={(id) => go(`users/${id}`)}
        onShow={(f) => {
          setFilter(f);
          go("users");
        }}
      />
    );
  };

  return (
    <div className="min-h-screen bg-background md:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-border bg-card md:block">
        {sidebar}
      </aside>

      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-card/95 px-4 py-3 backdrop-blur md:hidden">
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 bg-card p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Admin portal sections</SheetDescription>
            {sidebar}
          </SheetContent>
        </Sheet>
        <p className="font-black text-foreground">Admin portal</p>
      </header>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
        <div className="mx-auto w-full max-w-5xl">{content()}</div>
      </main>
    </div>
  );
}
