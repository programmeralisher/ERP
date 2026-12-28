import * as React from "react";
import { Button } from "@/components/ui/button";
import type { useNotices } from "@/lib/notifications";
import { fmtDateTime } from "@/lib/store";
import { AlertTriangle, ArrowLeft, Banknote, Bell } from "lucide-react";

type Notices = ReturnType<typeof useNotices>;

export function NoticeBell({ notices, onOpen }: { notices: Notices; onOpen: () => void }) {
  const count = notices.unread.length;
  return (
    <Button
      variant="outline"
      size="icon"
      className="relative h-9 w-9 shrink-0"
      aria-label={count ? `Notifications, ${count} new` : "Notifications"}
      onClick={onOpen}
    >
      <Bell className="h-4 w-4" />
      {count > 0 && (
        <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Button>
  );
}

export function NotificationsScreen({ notices, onBack }: { notices: Notices; onBack: () => void }) {
  // What was new on arrival stays highlighted while the screen is open.
  const [fresh] = React.useState(() => new Set(notices.unread.map((n) => n.id)));
  const { markRead } = notices;
  React.useEffect(() => markRead(), [markRead]);

  return (
    <main className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-black text-foreground">Notifications</h1>
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" /> Menu
          </Button>
        </div>
        {notices.notices.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            Payments and important updates will show here.
          </p>
        )}
        <ul className="space-y-2">
          {notices.notices.map((n) => (
            <li
              key={n.id}
              className={
                "flex gap-3 rounded-2xl border p-4 " +
                (n.important ? "border-destructive/50 bg-destructive/10" : "border-border bg-card")
              }
            >
              {n.important ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              ) : (
                <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm break-words text-foreground">
                  {n.important && <strong className="text-destructive">Important: </strong>}
                  {n.text}
                </p>
                {n.time && <p className="text-xs text-muted-foreground">{fmtDateTime(n.time)}</p>}
              </div>
              {fresh.has(n.id) && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="New" />
              )}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
