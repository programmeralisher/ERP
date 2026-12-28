/** Settings, owner only: choose the shop's logo. */
import * as React from "react";
import { AppMark, ShopLogo } from "@/components/ShopLogo";
import { LOGO_EMOJIS, setLogo, toLogoImage, useLogo } from "@/lib/logo";
import { Check, ImagePlus } from "lucide-react";

function Choice({
  icon,
  label,
  selected,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={
          "flex w-full items-center gap-3 px-3 py-3 text-left text-sm text-foreground hover:bg-accent " +
          (selected ? "bg-secondary font-semibold" : "")
        }
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center">{icon}</span>
        <span className="min-w-0 flex-1">{label}</span>
        {selected && <Check className="h-4 w-4 shrink-0 text-primary" />}
      </button>
    </li>
  );
}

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
      <ul
        aria-label="Logo"
        className="max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border"
      >
        <Choice
          icon={<ImagePlus className="h-5 w-5" />}
          label="Choose from your gallery"
          selected={logo.startsWith("data:")}
          onClick={() => input.current?.click()}
        />
        <Choice
          icon={<AppMark className="h-5 w-5" />}
          label="App logo"
          selected={!logo}
          onClick={() => choose("")}
        />
        {LOGO_EMOJIS.map(([emoji, label]) => (
          <Choice
            key={emoji}
            icon={<span className="text-xl leading-none">{emoji}</span>}
            label={label}
            selected={logo === emoji}
            onClick={() => choose(emoji)}
          />
        ))}
      </ul>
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
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
