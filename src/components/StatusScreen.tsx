import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";

/** Shown instead of the app: waiting for approval, blocked, or a loading problem. */
export function StatusScreen({
  title,
  message,
  onSignOut,
}: {
  title: string;
  message: string;
  onSignOut: () => void;
}) {
  return (
    <AuthCard title={title} subtitle={message}>
      <Button variant="outline" className="mt-6 w-full" onClick={onSignOut}>
        Sign out
      </Button>
    </AuthCard>
  );
}
