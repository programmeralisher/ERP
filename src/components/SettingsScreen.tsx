import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuditLog } from "@/components/AuditLog";
import { CreditOwners } from "@/components/CreditOwners";
import { DeletedCredits } from "@/components/DeletedCredits";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { type Store } from "@/lib/store";
import { TemplateSetting } from "@/components/TemplateSetting";
import { LegalText } from "@/components/Consent";
import type { Shop } from "@/lib/shop";
import { downloadBackupPdf } from "@/lib/pdf";
import { LogoPicker } from "@/components/LogoPicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { THEMES, toThemeId } from "@/lib/themes";
import { Download, History, LogOut } from "lucide-react";

export function SettingsScreen({
  store,
  userId,
  owner,
  onSignOut,
}: {
  store: Store;
  userId: string;
  owner: Shop | null; // null for workers
  onSignOut: () => void;
}) {
  const { settings } = store.data;
  const ownerShopId = owner?.id ?? null;
  const [wa, setWa] = React.useState(settings.whatsapp);
  React.useEffect(() => setWa(settings.whatsapp), [settings.whatsapp]);

  return (
    <div className="space-y-4">
      <Section title="Appearance">
        <p className="mb-2 text-sm text-muted-foreground">Choose theme</p>
        <Select
          value={settings.theme}
          onValueChange={(v) => store.setSettings({ theme: toThemeId(v) })}
        >
          <SelectTrigger aria-label="Theme" className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {THEMES.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                <span className="flex items-center gap-3">
                  <span
                    className="h-5 w-5 shrink-0 rounded-full border border-border"
                    style={{
                      background: `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)`,
                    }}
                  />
                  {t.label}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Section>

      {ownerShopId && (
        <Section title="Shop logo">
          <LogoPicker shopId={ownerShopId} />
        </Section>
      )}

      <Section title="WhatsApp number">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input
            value={wa}
            onChange={(e) => setWa(e.target.value)}
            placeholder="Connected number e.g. 03001234567"
          />
          <Button
            className="shrink-0"
            onClick={() => {
              store.setSettings({ whatsapp: wa.trim() });
            }}
          >
            Save
          </Button>
        </div>
      </Section>

      {owner && (
        <Section title="WhatsApp message template">
          <TemplateSetting shop={owner} />
        </Section>
      )}

      <Section title="Manage credit owners">
        <CreditOwners store={store} canDelete={!!owner} />
      </Section>

      {owner && (
        <Section title="Recover deleted credits">
          <DeletedCredits store={store} />
        </Section>
      )}

      <Section title="Data">
        {ownerShopId && (
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" className="mb-2 h-11 w-full justify-start">
                <History className="h-4 w-4" /> See history
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-auto p-3">
              <DialogHeader>
                <DialogTitle>History</DialogTitle>
              </DialogHeader>
              <AuditLog shopId={ownerShopId} userId={userId} members={[]} />
            </DialogContent>
          </Dialog>
        )}
        <Button
          variant="outline"
          className="h-11 w-full justify-start"
          onClick={() => downloadBackupPdf(store.data)}
        >
          <Download className="h-4 w-4" /> Backup all data (PDF)
        </Button>
      </Section>

      <Dialog>
        <DialogTrigger asChild>
          <Button variant="ghost" className="h-11 w-full">
            Privacy policy and terms
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Privacy policy and terms</DialogTitle>
          </DialogHeader>
          <LegalText />
        </DialogContent>
      </Dialog>

      <Button variant="destructive" className="h-11 w-full" onClick={onSignOut}>
        <LogOut className="h-4 w-4" /> Sign out
      </Button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <h3 className="mb-3 text-sm font-bold text-foreground">{title}</h3>
      {children}
    </div>
  );
}
