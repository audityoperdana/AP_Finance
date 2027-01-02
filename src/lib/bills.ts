import { cycleOf, dueDateIn, isOpen, isScheduled } from "@/lib/subscriptions";
import { currentMonthKey, daysInMonth, monthStart, todayJakarta } from "@/lib/format";

export type BillKind = "household" | "subscription" | "other" | "credit_card" | "paylater" | "instalment";
export const RECURRING_KINDS: BillKind[] = ["household", "subscription", "other"];
export const DEBT_KINDS: BillKind[] = ["credit_card", "paylater", "instalment"];

export const BILL_KIND_LABEL: Record<BillKind, string> = {
  household: "Tagihan rumah tangga",
  subscription: "Langganan",
  other: "Lainnya",
  credit_card: "Kartu kredit",
  paylater: "Paylater",
  instalment: "Cicilan pinjaman",
};

export interface Bill {
  id: string;
  kind: BillKind;
  name: string;
  provider: string | null;
  amount: number;
  due_day: number;
  start_month: string;
  total_instalments: number | null;
  category_id: string | null;
  liability_account_id: string | null;
  pay_from_account_id: string | null;
  notes: string | null;
  archived_at: string | null;
  // Kolom langganan (migrasi 20261231000000)
  brand: string | null;
  frequency: "monthly" | "yearly";
  paused_at: string | null;
  active_from: string | null;
  // Siklus (migrasi 20270102000000). Kosong = ikuti frequency.
  cycle_unit?: "week" | "month" | null;
  cycle_count?: number | null;
  cycle_anchor?: string | null;
}
export interface BillPayment { id: string; bill_id: string; period: string; amount: number; paid_on: string; transaction_id: string | null }

export type BillStatus = "paid" | "overdue" | "due_soon" | "upcoming" | "not_started" | "finished";

export interface BillView extends Bill {
  period: string; // bulan berjalan (YYYY-MM-01)
  dueDate: string; // YYYY-MM-DD bulan ini
  daysLeft: number; // negatif = terlambat
  status: BillStatus;
  paidThisPeriod: BillPayment | null;
  paidCount: number;
  paidTotal: number;
  remainingCount: number | null;
  remainingAmount: number | null;
}

const monthly = (b: Bill) => { const c = cycleOf(b); return c.unit === "month" && c.count === 1; };

/** Hitung status setiap tagihan untuk bulan berjalan (zona Asia/Jakarta). */
export function buildBillViews(bills: Bill[], payments: BillPayment[], monthKey = currentMonthKey()): BillView[] {
  const period = monthStart(monthKey);
  const today = todayJakarta();
  const dayToday = Number(today.slice(8, 10));
  // Yang dijeda, atau yang siklusnya tidak jatuh di bulan ini, tidak ikut dihitung kecuali sudah dibayar.
  const inMonth = bills.filter((b) =>
    payments.some((p) => p.bill_id === b.id && p.period === period) || (isOpen(b, dueDateIn(b.due_day, monthKey)) && (monthly(b) || isScheduled(b, monthKey))));
  return inMonth.map((b) => {
    const mine = payments.filter((p) => p.bill_id === b.id);
    const paidThisPeriod = mine.find((p) => p.period === period) ?? null;
    const dueDay = Math.min(b.due_day, daysInMonth(monthKey));
    const dueDate = `${monthKey}-${String(dueDay).padStart(2, "0")}`;
    const daysLeft = dueDay - dayToday;
    const paidCount = mine.length;
    const paidTotal = mine.reduce((s, p) => s + Number(p.amount), 0);
    const remainingCount = b.total_instalments ? Math.max(0, b.total_instalments - paidCount) : null;
    const remainingAmount = remainingCount !== null ? remainingCount * b.amount : null;
    let status: BillStatus;
    if (b.start_month > period) status = "not_started";
    else if (paidThisPeriod) status = "paid";
    else if (remainingCount === 0) status = "finished";
    else if (daysLeft < 0) status = "overdue";
    else if (daysLeft <= 3) status = "due_soon";
    else status = "upcoming";
    return { ...b, amount: Number(b.amount), period, dueDate, daysLeft, status, paidThisPeriod, paidCount, paidTotal, remainingCount, remainingAmount };
  });
}

export function statusLabel(v: BillView): string {
  switch (v.status) {
    case "paid": return "Lunas bulan ini";
    case "overdue": return `Terlambat ${-v.daysLeft} hari`;
    case "due_soon": return v.daysLeft === 0 ? "Jatuh tempo hari ini" : `Jatuh tempo ${v.daysLeft} hari lagi`;
    case "upcoming": return `Jatuh tempo tgl ${Number(v.dueDate.slice(8, 10))}`;
    case "not_started": return "Belum mulai";
    case "finished": return "Cicilan selesai";
  }
}
