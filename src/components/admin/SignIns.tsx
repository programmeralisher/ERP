import { Card } from "@/components/admin/AdminUserPage";
import { countryName, fmtSeen, useSignIns, type Account } from "@/lib/admin";
import { MapPin } from "lucide-react";

/** Latest sign-ups and logins: everyone's, or only those of one shop's people. */
export function SignIns({
  accounts,
  uids,
  onOpen,
}: {
  accounts: Account[];
  uids?: string[];
  onOpen?: (id: string) => void;
}) {
  const list = useSignIns(uids);
  const people = new Map(
    accounts.flatMap((account) =>
      [account.owner, ...account.workers].map((member) => [member.uid, { member, account }]),
    ),
  );

  return (
    <Card title="Recent sign-ins">
      <p className="text-xs text-muted-foreground">
        Location is what the person's device reported, if they allowed it. Country is estimated from
        its time zone.
      </p>
      {!list && <p className="animate-pulse text-sm text-muted-foreground">Loading…</p>}
      {list?.length === 0 && <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>}
      <ul className="space-y-2">
        {list?.map((s) => {
          const person = people.get(s.uid);
          const name = person?.member.name ?? s.email;
          return (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
            >
              <div className="min-w-0">
                {person && onOpen ? (
                  <button
                    className="block max-w-full truncate font-semibold text-foreground hover:underline"
                    onClick={() => onOpen(person.account.id)}
                  >
                    {name}
                  </button>
                ) : (
                  <p className="truncate font-semibold text-foreground">{name}</p>
                )}
                <p className="truncate text-xs text-muted-foreground">
                  {person
                    ? `${person.member.role === "owner" ? "Owner" : "Worker"} · ${person.account.shop.name}`
                    : "Not in a shop now"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {s.kind === "signup" ? "Signed up" : "Logged in"} {fmtSeen(s.at)}
                </p>
              </div>
              <div className="shrink-0 text-right text-xs text-muted-foreground">
                <p className="text-foreground">{countryName(s.country)}</p>
                {s.location ? (
                  <a
                    href={`https://www.google.com/maps?q=${s.location.lat},${s.location.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary underline"
                  >
                    <MapPin className="h-3.5 w-3.5" /> Open map
                  </a>
                ) : (
                  <p>Location not shared</p>
                )}
                {s.location && <p>within {fmtDistance(s.location.accuracy)}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const fmtDistance = (m: number) => (m < 1000 ? `${m} m` : `${Math.round(m / 1000)} km`);
