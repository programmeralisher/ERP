import * as React from "react";
import { AuthCard } from "@/components/AuthCard";
import { ShopFields } from "@/components/ShopFields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AuthError,
  discardNewAccount,
  errorMessage,
  sendVerification,
  signUp,
  workerAccount,
} from "@/lib/auth";
import { stashShop } from "@/lib/pending-shop";
import { normalizePhone } from "@/lib/phone";
import { checkShopForm, createOrJoinShop, emptyShopForm } from "@/lib/shop";
import { locate, recordSignIn } from "@/lib/sign-ins";

export function Signup({
  onBusy,
  onSwitch,
  onBack,
}: {
  /** Keeps this screen mounted until the account and the shop are both set up. */
  onBusy: (busy: boolean) => void;
  onSwitch: () => void;
  onBack: () => void;
}) {
  const [shop, setShop] = React.useState(emptyShopForm);
  const [email, setEmail] = React.useState("");
  const [pwd, setPwd] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const worker = shop.mode === "join";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    onBusy(true);
    let created = false;
    try {
      checkShopForm(shop);
      if (pwd !== confirm) throw new AuthError("Passwords do not match.");
      if (worker) {
        const phone = normalizePhone(shop.phone);
        if (!phone) throw new AuthError("Please enter a valid phone number.");
        const place = locate();
        const account = await workerAccount(phone, pwd);
        created = account.created;
        await createOrJoinShop(account.user, shop, phone);
        void recordSignIn("signup", place);
      } else {
        const place = locate();
        const user = await signUp(email, pwd);
        // The shop is made once the email is verified, so nobody can create
        // shops with made-up addresses.
        stashShop(user.email, shop, place);
        // If this fails, the next screen has a button to send it again.
        await sendVerification().catch(() => {});
      }
    } catch (err) {
      // Without a shop the new account is useless, so free the email to try again.
      if (created) await discardNewAccount().catch(() => {});
      setError(errorMessage(err, "Could not create the account."));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };

  const input = (value: string, set: (v: string) => void) => ({
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      set(e.target.value);
      setError("");
    },
    className: "h-12 text-base",
  });

  return (
    <AuthCard title="Create account" subtitle="Sign up for ERP for Commercials">
      <form onSubmit={submit} className="mt-6 space-y-3">
        <ShopFields
          askPhone
          value={shop}
          onChange={(f) => {
            setShop(f);
            setError("");
          }}
        />
        {!worker && (
          <Input
            {...input(email, setEmail)}
            type="email"
            autoComplete="email"
            placeholder="Email"
          />
        )}
        <Input
          {...input(pwd, setPwd)}
          type="password"
          autoComplete="new-password"
          placeholder="Password (min 8 characters)"
        />
        <Input
          {...input(confirm, setConfirm)}
          type="password"
          autoComplete="new-password"
          placeholder="Confirm password"
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
          {busy ? "Please wait…" : "Sign up"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Your browser may ask for your location. It is saved with your account so the provider of
          this app can see where accounts are used. You can say no.
        </p>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <button className="font-semibold text-primary underline" onClick={onSwitch}>
          Log in
        </button>
      </p>
      <button
        className="mt-3 block w-full text-center text-xs text-muted-foreground underline"
        onClick={onBack}
      >
        Back
      </button>
    </AuthCard>
  );
}
