import * as React from "react";
import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { checkVerification, errorMessage, renewToken, sendVerification, signOut } from "@/lib/auth";
import { setLoginNotice } from "@/lib/verify-notice";

/** Blocks the app until the account has clicked the link sent to its email. */
export function VerifyEmail({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [notice, setNotice] = React.useState("");
  const [error, setError] = React.useState("");

  const opening = React.useRef(false);

  /**
   * Once verified, starts the app afresh. Carrying on with connections opened
   * before the click is what left it timing out until it was closed and reopened.
   */
  const open = React.useCallback(async () => {
    opening.current = true;
    setNotice("Email verified. Opening the app…");
    const patience = new Promise<never>((_, reject) => window.setTimeout(reject, 10_000));
    try {
      await Promise.race([renewToken(), patience]);
    } catch {
      setLoginNotice("Your email is verified. Please log in again.");
      await signOut().catch(() => {});
    }
    window.location.reload();
  }, []);

  const check = React.useCallback(async () => {
    if (opening.current) return true;
    const user = await checkVerification();
    if (user?.emailVerified && !opening.current) void open();
    return user?.emailVerified ?? false;
  }, [open]);

  // People usually click the link in another tab or app, then come back.
  // Checked while the screen is showing too, for a link opened on another device.
  React.useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void check().catch(() => {});
    };
    look();
    const every = window.setInterval(look, 4000);
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(every);
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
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
