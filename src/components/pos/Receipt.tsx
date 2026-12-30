import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizePhone } from "@/lib/phone";
import type { Sale } from "@/lib/pos-store";
import { billText, printReceipt } from "@/lib/print";
import { MessageCircle, Printer } from "lucide-react";

/** The bill as text, with printing and WhatsApp. */
export function Receipt({ shop, sale, phone }: { shop: string; sale: Sale; phone?: string }) {
  const [number, setNumber] = React.useState(phone ?? "");
  const send = () => {
    const to = normalizePhone(number);
    if (!to) return void toast.error("Enter a valid WhatsApp number.");
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(billText(shop, sale))}`, "_blank");
  };
  return (
    <div className="space-y-3">
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-border p-3 text-xs text-foreground">
        {billText(shop, sale)}
      </pre>
      <Button className="w-full" variant="outline" onClick={() => printReceipt(shop, sale)}>
        <Printer className="h-4 w-4" /> Print receipt
      </Button>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input
          value={number}
          inputMode="tel"
          onChange={(e) => setNumber(e.target.value)}
          placeholder="WhatsApp number"
        />
        <Button variant="outline" onClick={send}>
          <MessageCircle className="h-4 w-4" /> Send
        </Button>
      </div>
    </div>
  );
}
