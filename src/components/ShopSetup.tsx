import * as React from "react";
import { AuthCard } from "@/components/AuthCard";
import { ShopFields } from "@/components/ShopFields";
import { Button } from "@/components/ui/button";
import { errorMessage, isPhoneEmail, type AuthUser } from "@/lib/auth";
import { forgetShop, readShop } from "@/lib/pending-shop";
import { createOrJoinShop, emptyShopForm } from "@/lib/shop";
import { recordSignIn } from "@/lib/sign-ins";

/** For a signed-in account with no shop: new, rejected or removed. */
export function ShopSetup({ user, onSignOut }: { user: AuthUser; onSignOut: () => void }) {
  const byPhone = isPhoneEmail(user.email);
  const [pending] = React.useState(() => readShop(user.email));
  const [form, setForm] = React.useState(
    () => pending?.form ?? { ...emptyShopForm, ...(byPhone ? { mode: "join" as const } : {}) },
  );
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(!!pending);

  // Finishes the sign-up of an owner who has just verified their email.
  const started = React.useRef(false);
  React.useEffect(() => {
    if (!pending || started.current) return;
    started.current = true;
    createOrJoinShop(user, pending.form).then(
      () => {
        forgetShop();
        void recordSignIn("signup", Promise.resolve(pending.place));
      },
      (err) => {
        setError(errorMessage(err, "Could not set up the shop."));
        setBusy(false);
      },
    );
  }, [pending, user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      // A phone account's address carries its number: p923001234567.0@…
      await createOrJoinShop(user, form, byPhone ? user.email.slice(1).split(".")[0] : "");
      forgetShop();
    } catch (err) {
      setError(errorMessage(err, "Could not set up the shop."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Choose your shop"
      subtitle={`${byPhone ? "This account" : user.email} is not part of a shop yet`}
    >
      <form onSubmit={submit} className="mt-6 space-y-3">
        <ShopFields
          joinOnly={byPhone}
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
