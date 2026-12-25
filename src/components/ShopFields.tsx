import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ShopForm } from "@/lib/shop";

/** Fields for creating a shop (owner) or joining one (worker). */
export function ShopFields({
  value,
  onChange,
}: {
  value: ShopForm;
  onChange: (f: ShopForm) => void;
}) {
  const field = (key: "shopName" | "shopId" | "secretKey" | "name") => ({
    value: value[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      onChange({ ...value, [key]: e.target.value }),
    className: "h-12 text-base",
  });

  return (
    <>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(
          [
            ["create", "Create a shop"],
            ["join", "Join as worker"],
          ] as const
        ).map(([mode, label]) => (
          <Button
            key={mode}
            type="button"
            variant={value.mode === mode ? "default" : "ghost"}
            onClick={() => onChange({ ...value, mode })}
          >
            {label}
          </Button>
        ))}
      </div>
      <Input {...field("name")} autoComplete="name" placeholder="Your name" />
      {value.mode === "create" ? (
        <Input {...field("shopName")} placeholder="Shop name, e.g. Bismillah Shop" />
      ) : (
        <Input {...field("shopId")} autoCapitalize="characters" placeholder="Shop ID" />
      )}
      <Input
        {...field("secretKey")}
        type="password"
        autoComplete="off"
        placeholder={value.mode === "create" ? "Choose a shop secret key" : "Shop secret key"}
      />
    </>
  );
}
