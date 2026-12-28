import * as React from "react";
import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage, resetPassword, signIn } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { takeLoginNotice } from "@/lib/verify-notice";
import { locate, recordSignIn } from "@/lib/sign-ins";

export function Login({ onSwitch, onBack }: { onSwitch: () => void; onBack: () => void }) {
  const [email, setEmail] = React.useState("");
  const [pwd, setPwd] = React.useState("");
  const [forgot, setForgot] = React.useState(false);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState(takeLoginNotice);
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (forgot) {
        await resetPassword(email);
        // Same message either way, so this cannot be used to discover accounts.
        setNotice("If that email has an account, a reset link is on its way. Check spam too.");
      } else {
        // Admins see these records; they are not in them. Their login has no "@".
        const admin = !email.includes("@") && !normalizePhone(email);
        const place = admin || email.trim().endsWith("@b2b-erp-d0096.web.app") ? null : locate();
        await signIn(email, pwd);
        if (place) void recordSignIn("login", place);
      }
    } catch (err) {
      setError(errorMessage(err, forgot ? "Could not send the link." : "Could not sign in."));
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    setForgot((f) => !f);
    setError("");
    setNotice("");
  };

  return (
    <AuthCard
      title={forgot ? "Reset password" : "Log in"}
      subtitle={forgot ? "We will email you a reset link" : "Welcome back to ERP for Commercials"}
    >
      <form onSubmit={submit} className="mt-6 space-y-3">
        <Input
          type={forgot ? "email" : "text"}
          inputMode={forgot ? "email" : "text"}
          autoCapitalize="none"
          autoFocus
          autoComplete="username"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError("");
          }}
          placeholder={forgot ? "Email" : "Email (owner) or phone number (worker)"}
          className="h-12 text-base"
        />
        {!forgot && (
          <Input
            type="password"
            autoComplete="current-password"
            value={pwd}
            onChange={(e) => {
              setPwd(e.target.value);
              setError("");
            }}
            placeholder="Password"
            className="h-12 text-base"
          />
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {notice && <p className="text-sm text-success">{notice}</p>}
        <Button type="submit" disabled={busy} className="h-12 w-full text-base font-semibold">
          {busy ? "Please wait…" : forgot ? "Send reset link" : "Log in"}
        </Button>
        {forgot && (
          <p className="text-center text-xs text-muted-foreground">
            Workers who sign in by phone: ask your shop owner to reset your password.
          </p>
        )}
        {!forgot && (
          <p className="text-center text-xs text-muted-foreground">
            Your browser may ask for your location. It is saved when you log in so the provider of
            this app can see where accounts are used. You can say no.
          </p>
        )}
      </form>
      <button
        className="mt-3 block w-full text-center text-sm font-semibold text-primary underline"
        onClick={toggle}
      >
        {forgot ? "Back to log in" : "Forgot password?"}
      </button>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        No account?{" "}
        <button className="font-semibold text-primary underline" onClick={onSwitch}>
          Sign up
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
