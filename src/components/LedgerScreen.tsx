import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { balanceOf, fmtDate, fmtMoney, type Customer, type Store } from "@/lib/store";
import { downloadLedgerPdf } from "@/lib/pdf";
import { PERIOD_LABELS, ledgerPeriod, type LedgerPeriod } from "@/lib/periods";
import { useProgressive } from "@/hooks/use-progressive";
import { TypeMark } from "@/components/TypeMark";
import {
  DEFAULTER_MONTHS,
  TYPE_LABELS,
  isOverdue,
  typeOf,
  type CustomerType,
} from "@/lib/customer-type";
import { ArrowLeft, Download, Plus, Trash2 } from "lucide-react";

export function LedgerScreen({
  store,
  customerId,
  onBack,
}: {
  store: Store;
  customerId: string;
  onBack: () => void;
}) {
  const customer = store.data.customers.find((c) => c.id === customerId);
  const [payOpen, setPayOpen] = React.useState(false);
  const [payAmount, setPayAmount] = React.useState("");
  const [payNote, setPayNote] = React.useState("");
  const [desc, setDesc] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [period, setPeriod] = React.useState<LedgerPeriod>("all");
  const [first, setFirst] = React.useState("");
  const [last, setLast] = React.useState("");

  // Entries arrive already sorted, oldest first.
  const range = ledgerPeriod(period, first, last);
  const entries = React.useMemo(
    () =>
      (customer?.entries ?? []).filter((e) => {
        const time = Date.parse(e.date);
        return time >= range.from && time < range.to;
      }),
    [customer, range.from, range.to],
  );
  const { visible, sentinel, more } = useProgressive(entries, 100);
  const sumOf = (type: "item" | "payment") =>
    entries.reduce((s, e) => (e.type === type ? s + e.amount : s), 0);

  if (!customer) return null;
  const c: Customer = customer;
  const total = balanceOf(c);
  const type = typeOf(c);

  const addItem = () => {
    const amt = Number(amount);
    if (!desc.trim() || !amt) return;
    store.addEntry(c.id, {
      type: "item",
      description: desc.trim(),
      amount: amt,
      date: new Date().toISOString(),
    });
    setDesc("");
    setAmount("");
  };

  const recordPayment = () => {
    const amt = Number(payAmount);
    if (!amt) return;
    store.addEntry(c.id, {
      type: "payment",
      description: payNote.trim() || "Payment received",
      amount: amt,
      date: new Date().toISOString(),
    });
    setPayAmount("");
    setPayNote("");
    setPayOpen(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 sm:flex sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="outline" size="icon" onClick={onBack} className="shrink-0">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-lg font-black text-foreground">{c.name}</h2>
              <TypeMark type={type} />
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {c.contact || "No contact"}
              {isOverdue(c) && ` · no payment for ${DEFAULTER_MONTHS} months`}
            </p>
          </div>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-auto">
          <Select value={type} onValueChange={(v) => store.setType(c.id, v as CustomerType)}>
            <SelectTrigger aria-label="Customer type" className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="regular">{TYPE_LABELS.regular}</SelectItem>
              <SelectItem value="defaulter">
                <span className="font-semibold text-destructive">{TYPE_LABELS.defaulter}</span>
              </SelectItem>
              <SelectItem value="star">★ {TYPE_LABELS.star}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={period} onValueChange={(v) => setPeriod(v as LedgerPeriod)}>
            <SelectTrigger aria-label="Dates" className="h-9 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PERIOD_LABELS).map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => downloadLedgerPdf(c, entries, range.label)}>
            <Download className="h-4 w-4" /> PDF
          </Button>
        </div>
      </div>

      {period === "custom" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-xs text-muted-foreground">
            From
            <Input type="date" value={first} onChange={(e) => setFirst(e.target.value)} />
          </label>
          <label className="text-xs text-muted-foreground">
            To
            <Input type="date" value={last} onChange={(e) => setLast(e.target.value)} />
          </label>
        </div>
      )}
      {period !== "all" && (
        <p className="mt-2 text-xs text-muted-foreground">
          {range.label}: credit {fmtMoney(sumOf("item"))} · paid {fmtMoney(sumOf("payment"))}
        </p>
      )}

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex">
        <Input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Item description e.g. Brufen syp"
          className="min-w-0"
        />
        <Input
          value={amount}
          inputMode="numeric"
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount"
          className="w-28 sm:w-36"
        />
        <Button onClick={addItem} className="col-span-2 sm:col-auto">
          <Plus className="h-4 w-4" /> Add item
        </Button>
      </div>

      <div className="mt-4 flex-1 overflow-auto rounded-2xl border border-border">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="sticky top-0 bg-secondary text-secondary-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">S.No</th>
              <th className="px-3 py-2 text-left font-semibold">Item description</th>
              <th className="px-3 py-2 text-right font-semibold">Amount</th>
              <th className="px-3 py-2 text-left font-semibold">Date</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-10 text-center text-muted-foreground">
                  {c.entries.length ? "No entries in these dates." : "No entries yet."}
                </td>
              </tr>
            )}
            {visible.map((e, i) => (
              <tr key={e.id} className="border-t border-border">
                <td className="px-3 py-1.5 text-muted-foreground">{i + 1}</td>
                <td className="px-3 py-1.5">
                  <EditableCell
                    className="w-full rounded bg-transparent px-1 py-1 outline-none focus:bg-accent"
                    value={e.description}
                    onSave={(v) => store.editEntry(c.id, e.id, { description: v })}
                  />
                </td>
                <td className="px-3 py-1.5 text-right">
                  <EditableCell
                    className={
                      "w-24 rounded bg-transparent px-1 py-1 text-right outline-none focus:bg-accent " +
                      (e.type === "payment" ? "text-success" : "")
                    }
                    value={String(e.amount)}
                    inputMode="numeric"
                    onSave={(v) => store.editEntry(c.id, e.id, { amount: Number(v) || 0 })}
                  />
                  {e.type === "payment" && <span className="ml-1 text-xs text-success">paid</span>}
                </td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">
                  {fmtDate(e.date)}
                </td>
                <td className="px-2">
                  <button
                    onClick={() => store.removeEntry(c.id, e.id)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Erase entry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {more && <div ref={sentinel} className="h-8" />}
      </div>

      <div className="sticky bottom-0 mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-lg">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Total amount</p>
          <p className="truncate text-2xl font-black text-foreground">{fmtMoney(total)}</p>
        </div>
        <Button variant="success" className="h-11 shrink-0" onClick={() => setPayOpen(true)}>
          Record payment
        </Button>
      </div>

      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record payment · {c.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              autoFocus
              inputMode="numeric"
              placeholder="Amount received"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
            <Input
              placeholder="Note (optional)"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              Current total {fmtMoney(total)} → {fmtMoney(total - (Number(payAmount) || 0))}
            </p>
          </div>
          <DialogFooter>
            <Button variant="success" className="w-full" onClick={recordPayment}>
              Save payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditableCell({
  value,
  onSave,
  ...props
}: {
  value: string;
  onSave: (value: string) => void;
  className: string;
  inputMode?: "numeric";
}) {
  // null while not being edited, so changes from other devices show through
  const [draft, setDraft] = React.useState<string | null>(null);
  return (
    <input
      {...props}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      onBlur={() => {
        if (draft !== null && draft !== value) onSave(draft);
        setDraft(null);
      }}
    />
  );
}
