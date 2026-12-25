/** Settings, owner only: choose the shop's logo. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { ShopLogo } from "@/components/ShopLogo";
import { LOGO_EMOJIS, setLogo, toLogoImage, useLogo } from "@/lib/logo";
import { ImagePlus } from "lucide-react";

export function LogoPicker({ shopId }: { shopId: string }) {
  const logo = useLogo(shopId);
  const input = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState("");

  const choose = (value: string) => {
    setError("");
    try {
      setLogo(shopId, value);
    } catch {
      setError("This device has no room to save that picture.");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <ShopLogo shopId={shopId} className="h-14 w-14" />
        <p className="text-xs text-muted-foreground">Saved on this device only.</p>
      </div>
      <div className="grid grid-cols-6 gap-2">
        {LOGO_EMOJIS.map(([emoji, label]) => (
          <button
            key={emoji}
            aria-label={label}
            title={label}
            aria-pressed={logo === emoji}
            onClick={() => choose(emoji)}
            className={
              "h-11 rounded-xl border text-xl " +
              (logo === emoji ? "border-primary ring-2 ring-primary" : "border-border")
            }
          >
            {emoji}
          </button>
        ))}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            choose(await toLogoImage(file));
          } catch {
            setError("That file could not be read as a picture.");
          }
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => input.current?.click()}>
          <ImagePlus className="h-4 w-4" /> Choose from gallery
        </Button>
        {logo && (
          <Button variant="ghost" onClick={() => choose("")}>
            Use app logo
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
