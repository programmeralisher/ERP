import { Button } from "@/components/ui/button";
import { Building2, Landmark, ShoppingCart } from "lucide-react";

export function LandingScreen({
  onLogin,
  onSignup,
}: {
  onLogin: () => void;
  onSignup: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-secondary to-background px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-xl">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Building2 className="h-8 w-8" />
        </div>
        <h1 className="mt-6 text-4xl font-black tracking-tight text-foreground">ERP</h1>
        <p className="mt-2 text-base font-semibold text-foreground">for Commercials</p>
        <div className="mt-5 grid gap-2 text-left text-sm text-muted-foreground">
          <div className="flex items-center gap-3 rounded-xl bg-secondary px-4 py-3">
            <ShoppingCart className="h-4 w-4 shrink-0 text-primary" />
            <span>POS</span>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-secondary px-4 py-3">
            <Landmark className="h-4 w-4 shrink-0 text-primary" />
            <span>Enterprise Liquidity Management System</span>
          </div>
        </div>
        <div className="mt-7 grid gap-3">
          <Button className="h-12 w-full text-base font-semibold" onClick={onLogin}>
            Log in
          </Button>
          <Button
            variant="outline"
            className="h-12 w-full text-base font-semibold"
            onClick={onSignup}
          >
            Sign up
          </Button>
        </div>
      </div>
    </main>
  );
}
