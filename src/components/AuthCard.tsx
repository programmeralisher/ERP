import * as React from "react";
import { Building2 } from "lucide-react";

/** Centred card used by every screen before the app itself. */
export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-secondary to-background px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-xl">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Building2 className="h-7 w-7" />
        </div>
        <h1 className="mt-6 text-center text-2xl font-black text-foreground">{title}</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}
