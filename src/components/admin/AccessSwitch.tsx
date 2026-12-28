import { Switch } from "@/components/ui/switch";
import { setDisabled, type Account } from "@/lib/admin";
import { run } from "@/lib/run";

/** On: the shop can use the app. Off: the owner and every worker are locked out. */
export function AccessSwitch({ account: { id, shop, owner } }: { account: Account }) {
  return (
    <Switch
      aria-label={`${owner.name} can use the app`}
      checked={!shop.disabled}
      onCheckedChange={(on) => {
        if (
          on ||
          window.confirm(`Deactivate ${owner.name}? The owner and all workers will be locked out.`)
        )
          run(setDisabled(id, !on), `${owner.name} ${on ? "activated" : "deactivated"}`);
      }}
    />
  );
}

export function StatusBadge({ account: { shop, active } }: { account: Account }) {
  const [label, tone] = shop.disabled
    ? ["Deactivated", "bg-destructive/15 text-destructive"]
    : active
      ? ["Active", "bg-success/15 text-success"]
      : ["Inactive", "bg-muted text-muted-foreground"];
  return (
    <span className={"shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold " + tone}>
      {label}
    </span>
  );
}
