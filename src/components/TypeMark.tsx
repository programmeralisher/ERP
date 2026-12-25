import { TYPE_LABELS, type CustomerType } from "@/lib/customer-type";
import { Star } from "lucide-react";

/** Red label for defaulters, star for star customers, nothing for regulars. */
export function TypeMark({ type }: { type: CustomerType }) {
  if (type === "star")
    return (
      <Star
        aria-label={TYPE_LABELS.star}
        className="h-4 w-4 shrink-0 fill-amber-400 text-amber-500"
      />
    );
  if (type === "defaulter")
    return (
      <span className="shrink-0 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">
        {TYPE_LABELS.defaulter}
      </span>
    );
  return null;
}
