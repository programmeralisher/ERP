import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { LandingScreen } from "@/components/LandingScreen";
import { Login } from "@/components/Login";
import { ShopApp } from "@/components/ShopApp";
import { ShopSetup } from "@/components/ShopSetup";
import { Signup } from "@/components/Signup";
import { StatusScreen } from "@/components/StatusScreen";
import { VerifyEmail } from "@/components/VerifyEmail";
import { useIsAdmin } from "@/lib/admin";
import { isPhoneEmail, onAuthChange, type AuthUser } from "@/lib/auth";
import { BlockedScreen } from "@/components/BlockedScreen";
import { Consent } from "@/components/Consent";
import { useProfile } from "@/lib/shop";
import { signOutAndClear } from "@/lib/sync";

// Shop users never load the portal.
const AdminPortal = React.lazy(() =>
  import("@/components/admin/AdminPortal").then((m) => ({ default: m.AdminPortal })),
);

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ERP for Commercials" },
      {
        name: "description",
        content:
          "ERP for Commercials: POS, credit management and Enterprise Liquidity Management System.",
      },
      { property: "og:title", content: "ERP for Commercials" },
      {
        property: "og:description",
        content: "POS, credit management and liquidity management in one place.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <Consent>
      <Screens />
      <Toaster richColors position="top-center" />
    </Consent>
  );
}

function Screens() {
  // undefined until Firebase has restored (or ruled out) a session
  const [user, setUser] = React.useState<AuthUser | null | undefined>(undefined);
  // A message left for the login screen opens it straight away.
  const [view, setView] = React.useState<"landing" | "login" | "signup">(() =>
    typeof window !== "undefined" && window.sessionStorage.getItem("erp-login-notice")
      ? "login"
      : "landing",
  );
  const [signingUp, setSigningUp] = React.useState(false);
  const profile = useProfile(user?.uid ?? null);
  const admin = useIsAdmin(user ?? null);

  React.useEffect(() => onAuthChange(setUser), []);

  React.useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  if (user === undefined) return null;

  if (!user || signingUp) {
    if (view === "login")
      return <Login onSwitch={() => setView("signup")} onBack={() => setView("landing")} />;
    if (view === "signup")
      return (
        <Signup
          onBusy={setSigningUp}
          onSwitch={() => setView("login")}
          onBack={() => setView("landing")}
        />
      );
    return <LandingScreen onLogin={() => setView("login")} onSignup={() => setView("signup")} />;
  }

  const handleSignOut = async () => {
    setView("landing");
    await signOutAndClear();
  };

  const loading = <p className="p-10 text-center text-sm text-muted-foreground">Loading…</p>;
  if (admin === undefined) return loading;
  if (admin)
    return (
      <React.Suspense fallback={loading}>
        <AdminPortal email={user.email} onSignOut={handleSignOut} />
      </React.Suspense>
    );

  if (profile.state === "loading") return loading;
  // Owners verify their email. Workers are vouched for by the owner who approves them.
  const worker = profile.state === "ready" && profile.member.role === "worker";
  if (!user.emailVerified && !worker && !isPhoneEmail(user.email))
    return <VerifyEmail email={user.email} onSignOut={handleSignOut} />;
  if (profile.state === "error")
    return (
      <StatusScreen
        title="Cannot load your account"
        message={`Check that Firestore is set up and its rules are published. (${profile.code})`}
        onSignOut={handleSignOut}
      />
    );
  if (profile.state === "none") return <ShopSetup user={user} onSignOut={handleSignOut} />;

  const { member } = profile;
  if (member.status === "pending")
    return (
      <StatusScreen
        title="Pending approval"
        message="The shop owner needs to approve your request. This screen updates by itself."
        onSignOut={handleSignOut}
      />
    );
  if (member.status !== "approved")
    return <BlockedScreen member={member} onSignOut={handleSignOut} />;

  return (
    <ShopApp key={`${member.shopId}:${member.uid}`} member={member} onSignOut={handleSignOut} />
  );
}
