import { useLogo } from "@/lib/logo";

/** The app's own mark: a shopfront awning over rising bars. */
export function AppMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 3h16l2 5a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 8z" />
      <rect x="4" y="16" width="4" height="5" rx="1" />
      <rect x="10" y="14" width="4" height="7" rx="1" />
      <rect x="16" y="12" width="4" height="9" rx="1" />
    </svg>
  );
}

export function ShopLogo({
  shopId,
  className = "h-9 w-9",
}: {
  shopId: string;
  className?: string;
}) {
  const logo = useLogo(shopId);
  return (
    <span
      className={
        "grid shrink-0 place-items-center overflow-hidden rounded-xl " +
        (logo ? "bg-secondary " : "bg-primary text-primary-foreground ") +
        className
      }
    >
      {logo.startsWith("data:") ? (
        <img src={logo} alt="" className="h-full w-full object-cover" />
      ) : logo ? (
        <span className="text-xl leading-none">{logo}</span>
      ) : (
        <AppMark className="h-3/5 w-3/5" />
      )}
    </span>
  );
}
