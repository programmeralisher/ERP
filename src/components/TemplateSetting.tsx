/** Settings, owner only: the words of the WhatsApp bill message. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_TEMPLATE, MAX_TEMPLATE, PLACEHOLDERS, fillTemplate } from "@/lib/message";
import { run } from "@/lib/run";
import { setShopTemplate, type Shop } from "@/lib/shop";

export function TemplateSetting({ shop }: { shop: Shop }) {
  const [draft, setDraft] = React.useState(shop.template || DEFAULT_TEMPLATE);
  React.useEffect(() => setDraft(shop.template || DEFAULT_TEMPLATE), [shop.template]);
  const save = (text: string) => run(setShopTemplate(shop.id, text), "Message saved");

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Used by everyone in the shop. These are replaced for each customer:{" "}
        {PLACEHOLDERS.map((p) => `{${p}}`).join(" ")}
      </p>
      <Textarea
        aria-label="Message template"
        rows={4}
        maxLength={MAX_TEMPLATE}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
        Preview:{" "}
        {fillTemplate(draft, {
          name: "Ali",
          amount: "Rs 2,000",
          shop: shop.name,
          month: new Date().toLocaleString("en-GB", { month: "long" }),
        })}
      </p>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => save(draft)}>
          Save and apply
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setDraft(DEFAULT_TEMPLATE);
            save("");
          }}
        >
          Use standard
        </Button>
      </div>
    </div>
  );
}
