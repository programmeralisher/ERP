import * as React from "react";
import { AuthCard } from "@/components/AuthCard";
import { ShopFields } from "@/components/ShopFields";
import { Button } from "@/components/ui/button";
import { errorMessage, type AuthUser } from "@/lib/auth";
import { createOrJoinShop, emptyShopForm } from "@/lib/shop";

/** For a signed-in account with no shop: new, rejected or removed. */
export function ShopSetup({ user, onSignOut }: { user: AuthUser; onSignOut: () => void }) {
  const [form, setForm] = React.useState(emptyShopForm);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await createOrJoinShop(user, form);
    } catch (err) {
      setError(errorMessage(err, "Could not set up the shop."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Choose your shop" subtitle={`${user.email} is not part of a shop yet`}>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <ShopFields
          value={form}
          onChange={(f) => {
            setForm(f);
            setError("");
          }}
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
          {busy ? "Please wait…" : form.mode === "create" ? "Create shop" : "Send join request"}
        </Button>
      </form>
      <Button variant="outline" className="mt-3 w-full" onClick={onSignOut}>
        Sign out
      </Button>
    </AuthCard>
  );
}
