import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthError, signUp } from "@/lib/auth";
import { Building2 } from "lucide-react";

export function Signup({
  onSuccess,
  onSwitch,
  onBack,
}: {
  onSuccess: () => void;
  onSwitch: () => void;
  onBack: () => void;
}) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [pwd, setPwd] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await signUp(name, email, pwd);
      onSuccess();
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Could not create account. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const clear = () => setError("");

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-secondary to-background px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-xl">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Building2 className="h-7 w-7" />
        </div>
        <h1 className="mt-6 text-center text-2xl font-black text-foreground">Create account</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Sign up for ERP for Commercials
        </p>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <Input
            autoFocus
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clear();
            }}
            placeholder="Full name"
            className="h-12 text-base"
          />
          <Input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clear();
            }}
            placeholder="Email"
            className="h-12 text-base"
          />
          <Input
            type="password"
            autoComplete="new-password"
            value={pwd}
            onChange={(e) => {
              setPwd(e.target.value);
              clear();
            }}
            placeholder="Password (min 8 characters)"
            className="h-12 text-base"
          />
          <Input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              clear();
            }}
            placeholder="Confirm password"
            className="h-12 text-base"
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
            {busy ? "Creating account…" : "Sign up"}
          </Button>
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
      </div>
    </main>
  );
}
