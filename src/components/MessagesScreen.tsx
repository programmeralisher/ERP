import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  balanceOf,
  fmtMoney,
  lastPaidLabel,
  monthKey,
  type Customer,
  type Store,
} from "@/lib/store";
import { fillTemplate } from "@/lib/message";
import { normalizePhone } from "@/lib/phone";
import { toast } from "sonner";
import { getBrandName } from "@/lib/brand";
import { useProgressive } from "@/hooks/use-progressive";
import { MessageCircle, Send } from "lucide-react";

const waLink = (num: string, text: string) => {
  const clean = normalizePhone(num);
  return clean ? `https://wa.me/${clean}?text=${encodeURIComponent(text)}` : null;
};

export function MessagesScreen({ store, template }: { store: Store; template: string }) {
  const mk = monthKey();
  const monthName = new Date().toLocaleString("en-GB", { month: "long" });
  const [custom, setCustom] = React.useState("");
  const [manualNumber, setManualNumber] = React.useState("");

  const { visible, sentinel, more } = useProgressive(store.data.customers);
  const statusOf = (c: Customer) =>
    c.paidMonths.includes(mk) ? "paid" : balanceOf(c) > 0 ? "unpaid" : "nothing due";
  const unpaid = store.data.customers.filter((c) => c.contact && statusOf(c) === "unpaid");
  const paid = store.data.customers.filter((c) => c.contact && statusOf(c) === "paid");

  // Browsers block several windows opened from one click, so bulk sending
  // steps through the recipients one click at a time.
  const [queue, setQueue] = React.useState<{ ids: string[]; index: number } | null>(null);
  const next = queue ? store.data.customers.find((c) => c.id === queue.ids[queue.index]) : null;

  const unpaidMsg = (c: Customer) =>
    custom.trim()
      ? custom
      : fillTemplate(template, {
          name: c.name,
          shop: getBrandName(),
          month: monthName,
          amount: fmtMoney(balanceOf(c)),
        });

  const paidMsg = (c: Customer) =>
    custom.trim()
      ? custom
      : `Assalam o Alaikum ${c.name}, your monthly bill at ${getBrandName()} is paid. Thank you!`;

  const send = (num: string, text: string) => {
    if (!num) return;
    const link = waLink(num, text);
    if (link) window.open(link, "_blank");
    else toast.error(`"${num}" is not a valid phone number.`);
  };

  const sendTo = (c: Customer) =>
    send(c.contact, statusOf(c) === "paid" ? paidMsg(c) : unpaidMsg(c));

  const startQueue = (list: Customer[]) => setQueue({ ids: list.map((c) => c.id), index: 0 });
  const advanceQueue = () =>
    setQueue((q) => (q && q.index + 1 < q.ids.length ? { ...q, index: q.index + 1 } : null));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-base font-bold text-foreground">Custom message (optional)</h2>
        <Textarea
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Leave empty to use the automatic bill message"
          className="mt-3"
        />
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input
            value={manualNumber}
            onChange={(e) => setManualNumber(e.target.value)}
            placeholder="Send to a number e.g. 0300-000000-0"
          />
          <Button
            className="shrink-0"
            onClick={() => send(manualNumber, custom.trim() || `Message from ${getBrandName()}`)}
          >
            <Send className="h-4 w-4" /> Send
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          variant="success"
          className="h-12"
          onClick={() => startQueue(unpaid)}
          disabled={unpaid.length === 0}
        >
          <MessageCircle className="h-4 w-4" /> Message all unpaid ({unpaid.length})
        </Button>
        <Button
          variant="outline"
          className="h-12"
          onClick={() => startQueue(paid)}
          disabled={paid.length === 0}
        >
          <MessageCircle className="h-4 w-4" /> Message all paid ({paid.length})
        </Button>
      </div>

      {queue && next && (
        <div className="space-y-3 rounded-2xl border border-primary/30 bg-card p-4">
          <p className="text-sm text-foreground">
            Message {queue.index + 1} of {queue.ids.length}: <strong>{next.name}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="success"
              onClick={() => {
                sendTo(next);
                advanceQueue();
              }}
            >
              <Send className="h-4 w-4" /> Open WhatsApp
            </Button>
            <Button variant="outline" onClick={advanceQueue}>
              Skip
            </Button>
            <Button variant="ghost" onClick={() => setQueue(null)}>
              Stop
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {visible.map((c) => {
          const status = statusOf(c);
          return (
            <div
              key={c.id}
              className="animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-4"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{c.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {c.contact || "no contact"} ·{" "}
                  <span className={status === "unpaid" ? "text-destructive" : "text-success"}>
                    {status}
                  </span>{" "}
                  · {lastPaidLabel(c)}
                </p>
              </div>
              <Button
                size="sm"
                variant={status === "unpaid" ? "success" : "outline"}
                className="shrink-0"
                disabled={!c.contact || (status === "nothing due" && !custom.trim())}
                onClick={() => sendTo(c)}
              >
                <Send className="h-4 w-4" /> WhatsApp
              </Button>
            </div>
          );
        })}
        {more && <div ref={sentinel} className="h-8" />}
      </div>
    </div>
  );
}
