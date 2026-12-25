import * as React from "react";
import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { checkVerification, errorMessage, sendVerification, type AuthUser } from "@/lib/auth";

/** Blocks the app until the account has clicked the link sent to its email. */
export function VerifyEmail({
  email,
  onVerified,
  onSignOut,
}: {
  email: string;
  onVerified: (user: AuthUser) => void;
  onSignOut: () => void;
}) {
  const [notice, setNotice] = React.useState("");
  const [error, setError] = React.useState("");

  const check = React.useCallback(async () => {
    const user = await checkVerification();
    if (user?.emailVerified) onVerified(user);
    return user?.emailVerified ?? false;
  }, [onVerified]);

  // People usually click the link in another tab or app, then come back.
  React.useEffect(() => {
    const onFocus = () => void check().catch(() => {});
    onFocus();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [check]);

  const run = async (task: () => Promise<string>) => {
    setNotice("");
    setError("");
    try {
      setNotice(await task());
    } catch (err) {
      setError(errorMessage(err, "That did not work."));
    }
  };

  return (
    <AuthCard title="Verify your email" subtitle={`Open the link sent to ${email}`}>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        No email? Check the spam folder or send it again. If the address is wrong, sign out and sign
        up with the right one.
      </p>
      {error && <p className="mt-3 text-center text-sm text-destructive">{error}</p>}
      {notice && <p className="mt-3 text-center text-sm text-success">{notice}</p>}
      <Button
        className="mt-5 h-12 w-full text-base font-semibold"
        onClick={() =>
          run(async () => ((await check()) ? "" : "Not verified yet. Open the link first."))
        }
      >
        I have clicked the link
      </Button>
      <Button
        variant="outline"
        className="mt-3 w-full"
        onClick={() =>
          run(async () => {
            await sendVerification();
            return "Email sent.";
          })
        }
      >
        Send the email again
      </Button>
      <Button variant="ghost" className="mt-3 w-full" onClick={onSignOut}>
        Sign out
      </Button>
    </AuthCard>
  );
}
