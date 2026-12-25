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
import { downloadBackupPdf } from "@/lib/pdf";
import { THEMES } from "@/lib/themes";
import { Check, Download, History, LogOut } from "lucide-react";

export function SettingsScreen({
  store,
  historyOf,
  onSignOut,
}: {
  store: Store;
  historyOf: string | null; // shop id, for the owner only
  onSignOut: () => void;
}) {
  const { settings } = store.data;
  const [wa, setWa] = React.useState(settings.whatsapp);
  React.useEffect(() => setWa(settings.whatsapp), [settings.whatsapp]);

  return (
    <div className="space-y-4">
      <Section title="Appearance">
        <p className="mb-2 text-sm text-muted-foreground">Choose theme</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {THEMES.map((t) => (
            <Button
              key={t.id}
              variant="outline"
              aria-pressed={settings.theme === t.id}
              className={
                "h-12 justify-start gap-3 " +
                (settings.theme === t.id ? "border-primary ring-2 ring-primary" : "")
              }
              onClick={() => store.setSettings({ theme: t.id })}
            >
              <span
                className="h-6 w-6 shrink-0 rounded-full border border-border"
                style={{
                  background: `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)`,
                }}
              />
              {t.label}
              {settings.theme === t.id && <Check className="ml-auto h-4 w-4 text-primary" />}
            </Button>
          ))}
        </div>
      </Section>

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

      <Section title="Manage credit owners">
        <CreditOwners store={store} />
      </Section>

      <Section title="Recover deleted credits">
        <DeletedCredits store={store} />
      </Section>

      <Section title="Data">
        {historyOf && (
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
              <AuditLog shopId={historyOf} members={[]} />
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
