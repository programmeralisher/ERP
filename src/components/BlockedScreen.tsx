import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { useShopContact, type Member } from "@/lib/shop";
import { Mail } from "lucide-react";

export function BlockedScreen({ member, onSignOut }: { member: Member; onSignOut: () => void }) {
  const contact = useShopContact(member.shopId);
  const whom = contact ? `${contact.ownerName}, owner of ${contact.shopName},` : "your shop owner";
  const mail =
    contact &&
    `mailto:${contact.ownerEmail}?subject=${encodeURIComponent(`Please unblock my access to ${contact.shopName}`)}&body=${encodeURIComponent(
      `Dear ${contact.ownerName},\n\nMy access to ${contact.shopName} has been blocked. Please unblock it.\n\n${member.name}${member.phone ? `\n+${member.phone}` : ""}`,
    )}`;

  return (
    <AuthCard title="Access blocked" subtitle={`Dear ${member.name},`}>
      <p className="mt-4 text-center text-sm text-foreground">
        Your access to this application has been blocked. Ask {whom} to unblock your access.
      </p>
      {mail && (
        <Button asChild className="mt-6 h-12 w-full text-base font-semibold">
          <a href={mail}>
            <Mail className="h-4 w-4" /> Email {contact.ownerName}
          </a>
        </Button>
      )}
      <Button variant="outline" className="mt-3 w-full" onClick={onSignOut}>
        Sign out
      </Button>
    </AuthCard>
  );
}
