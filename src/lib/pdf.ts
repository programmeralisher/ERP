import jsPDF from "jspdf";
import autoTable, { type UserOptions } from "jspdf-autotable";
import { THEMES } from "./themes";
import {
  balanceOf,
  fmtDate,
  fmtMoney,
  monthKey,
  paidTotalOf,
  type AppData,
  type Customer,
  type Entry,
} from "./store";
import { getBrandName } from "./brand";

/** The chosen theme's heading colour, or null for a plain black and white page. */
const accent = (): [number, number, number] | null => {
  const id = document.documentElement.dataset["theme"];
  const colour = (THEMES.find((t) => t.id === id) ?? THEMES[0]).pdf;
  return colour ? [...colour] : null;
};

const tableStyle = (): UserOptions => {
  const colour = accent();
  return {
    theme: "grid",
    headStyles: colour
      ? { fillColor: colour, textColor: 255 }
      : { fillColor: 255, textColor: 0, lineWidth: 0.1, lineColor: 120 },
  };
};

const header = (doc: jsPDF, title: string, sub?: string) => {
  doc.setFontSize(16);
  doc.setTextColor(...(accent() ?? [0, 0, 0]));
  doc.text(`${getBrandName()} - Khatta`, 14, 16);
  doc.setTextColor(0);
  doc.setFontSize(12);
  doc.text(title, 14, 24);
  if (sub) {
    doc.setFontSize(9);
    doc.text(sub, 14, 30);
  }
};

export function downloadLedgerPdf(c: Customer, entries: Entry[], label: string) {
  const doc = new jsPDF();
  // The built-in PDF font has no en dash.
  const dates = label.replace("–", "-");
  header(doc, `Ledger: ${c.name}`, `${c.contact || "no contact"} · ${dates}`);
  const rows = entries.map((e, i) => [
    String(i + 1),
    e.type === "payment" ? `Payment - ${e.description || "received"}` : e.description,
    (e.type === "payment" ? "- " : "") + fmtMoney(e.amount),
    fmtDate(e.date),
  ]);
  autoTable(doc, {
    startY: 36,
    head: [["S.No", "Item description", "Amount", "Date"]],
    body: rows.length ? rows : [["-", "No entries in this period", "-", "-"]],
    ...tableStyle(),
  });
  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFontSize(12);
  doc.text(`Total outstanding: ${fmtMoney(balanceOf(c))}`, 14, y);
  doc.save(`${c.name.replace(/\s+/g, "-")}-${dates.replace(/\s+/g, "-")}.pdf`);
}

export function downloadReportsPdf(customers: Customer[]) {
  const doc = new jsPDF();
  const mk = monthKey();
  header(doc, `Reports - ${mk}`, new Date().toLocaleString());
  autoTable(doc, {
    startY: 36,
    head: [["#", "Name", "Contact", "Paid total", "Outstanding", "Status"]],
    body: customers.map((c, i) => [
      String(i + 1),
      c.name,
      c.contact,
      fmtMoney(paidTotalOf(c)),
      fmtMoney(balanceOf(c)),
      c.paidMonths.includes(mk) ? "PAID" : "PENDING",
    ]),
    ...tableStyle(),
  });
  doc.save(`reports-${mk}.pdf`);
}

export function downloadBackupPdf(data: AppData) {
  const doc = new jsPDF();
  header(doc, "Full data backup", new Date().toLocaleString());
  autoTable(doc, {
    startY: 36,
    head: [["Name", "Contact", "Entries", "Outstanding"]],
    body: data.customers.map((c) => [
      c.name,
      c.contact,
      String(c.entries.length),
      fmtMoney(balanceOf(c)),
    ]),
    ...tableStyle(),
  });
  data.customers.forEach((c) => {
    doc.addPage();
    header(doc, `Ledger: ${c.name}`, c.contact);
    autoTable(doc, {
      startY: 36,
      head: [["S.No", "Description", "Amount", "Date"]],
      body: c.entries.map((e, i) => [
        String(i + 1),
        (e.type === "payment" ? "Payment - " : "") + e.description,
        fmtMoney(e.amount),
        fmtDate(e.date),
      ]),
      ...tableStyle(),
    });
  });
  doc.save("backup.pdf");
}
