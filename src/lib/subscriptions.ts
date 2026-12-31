import type { Bill, BillPayment } from "@/lib/bills";
import { addMonths, daysInMonth, monthStart, rupiahShort } from "@/lib/format";

/** Hari sebelum jatuh tempo saat pengingat dikirim. */
export const REMINDER_DAYS = [7, 3, 1] as const;

export type OccurrenceStatus = "paid" | "overdue" | "today" | "upcoming";
export interface Occurrence {
  bill: Bill;
  period: string; // YYYY-MM-01
  date: string; // YYYY-MM-DD
  daysLeft: number; // negatif = terlambat
  status: OccurrenceStatus;
  payment: BillPayment | null;
  /** Yang dibayar bila lunas, selain itu perkiraannya */
  amount: number;
}

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Tanggal jatuh tempo di bulan itu. Tanggal 31 jatuh di hari terakhir pada bulan yang lebih pendek. */
export function dueDateIn(dueDay: number, monthKey: string): string {
  return `${monthKey}-${String(Math.min(dueDay, daysInMonth(monthKey))).padStart(2, "0")}`;
}

/** Apakah tagihan ini punya jadwal di bulan itu (belum melihat dijeda atau tidak)? */
export function isScheduled(b: Pick<Bill, "start_month" | "frequency">, monthKey: string): boolean {
  const diff = monthIndex(monthKey) - monthIndex(b.start_month);
  return diff >= 0 && (b.frequency !== "yearly" || diff % 12 === 0);
}

/** Jadwal yang belum dibayar masih berlaku? Saat dijeda, atau sebelum tanggal dilanjutkan, tidak ditagih. */
export function isOpen(b: Pick<Bill, "paused_at" | "active_from">, date: string): boolean {
  return !b.paused_at && !(b.active_from && date < b.active_from);
}

export type PaymentIndex = Map<string, BillPayment>;
export const indexPayments = (payments: BillPayment[]): PaymentIndex => new Map(payments.map((p) => [`${p.bill_id}:${p.period}`, p]));

export function occurrenceIn(bill: Bill, paid: PaymentIndex, monthKey: string, today: string): Occurrence | null {
  const period = monthStart(monthKey);
  const payment = paid.get(`${bill.id}:${period}`) ?? null;
  const date = dueDateIn(bill.due_day, monthKey);
  // Yang sudah dibayar selalu tampil, walau jadwalnya kemudian diubah atau dijeda.
  if (!payment && (!isScheduled(bill, monthKey) || !isOpen(bill, date))) return null;
  const daysLeft = daysBetween(today, date);
  const status: OccurrenceStatus = payment ? "paid" : daysLeft < 0 ? "overdue" : daysLeft === 0 ? "today" : "upcoming";
  return { bill, period, date, daysLeft, status, payment, amount: Number(payment ? payment.amount : bill.amount) };
}

export function occurrencesIn(bills: Bill[], paid: PaymentIndex, monthKey: string, today: string): Occurrence[] {
  return bills
    .map((b) => occurrenceIn(b, paid, monthKey, today))
    .filter((o): o is Occurrence => !!o)
    .sort((a, b) => a.date.localeCompare(b.date) || a.bill.name.localeCompare(b.bill.name));
}

/** Semua yang belum dibayar sejak mulai: yang terlambat, lalu satu jadwal berikutnya. */
export function openOccurrences(bill: Bill, paid: PaymentIndex, today: string): Occurrence[] {
  if (bill.paused_at) return [];
  const out: Occurrence[] = [];
  const last = Math.max(monthIndex(today), monthIndex(bill.start_month)) + 13;
  for (let k = bill.start_month.slice(0, 7); monthIndex(k) <= last; k = addMonths(k, 1)) {
    const o = occurrenceIn(bill, paid, k, today);
    if (!o || o.status === "paid") continue;
    out.push(o);
    if (o.status !== "overdue") break;
  }
  return out;
}

/** Jadwal berikutnya yang belum dibayar, hari ini atau sesudahnya. */
export function nextOccurrence(bill: Bill, paid: PaymentIndex, today: string): Occurrence | null {
  return openOccurrences(bill, paid, today).find((o) => o.status !== "overdue") ?? null;
}

/** Yang perlu diperhatikan sekarang: terlambat, atau jatuh tempo dalam 7 hari. */
export function needsAttention(bills: Bill[], paid: PaymentIndex, today: string): Occurrence[] {
  return bills
    .flatMap((b) => openOccurrences(b, paid, today))
    .filter((o) => o.daysLeft <= REMINDER_DAYS[0])
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function countdown(daysLeft: number): string {
  if (daysLeft === 0) return "Hari ini";
  if (daysLeft === 1) return "Besok";
  return daysLeft > 0 ? `${daysLeft} hari lagi` : `Terlambat ${-daysLeft} hari`;
}

export const yearlyCost = (b: Pick<Bill, "amount" | "frequency">) => Number(b.amount) * (b.frequency === "yearly" ? 1 : 12);
export const monthlyCost = (b: Pick<Bill, "amount" | "frequency">) => Math.round(yearlyCost(b) / 12);

export interface SpendPoint { key: string; paid: number; planned: number }

/** Per bulan dalam satu tahun: yang sudah dibayar dan yang masih terjadwal/terlambat. */
export function spendByMonth(bills: Bill[], paid: PaymentIndex, year: number, today: string): SpendPoint[] {
  return Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const point: SpendPoint = { key, paid: 0, planned: 0 };
    for (const o of occurrencesIn(bills, paid, key, today)) point[o.payment ? "paid" : "planned"] += o.amount;
    return point;
  });
}

export function spendByYear(bills: Bill[], paid: PaymentIndex, years: number[], today: string): SpendPoint[] {
  return years.map((y) => spendByMonth(bills, paid, y, today).reduce<SpendPoint>((s, m) => ({ key: s.key, paid: s.paid + m.paid, planned: s.planned + m.planned }), { key: String(y), paid: 0, planned: 0 }));
}

export interface ReviewFacts {
  paidCount: number;
  paidTotal: number;
  next: Occurrence | null;
  yearly: number;
  /** Angka besar di layar tinjau, dipilih dari data yang paling berguna untuk memutuskan */
  headline: { value: string; label: string; graphic: "timeline" | "blocks" | "climb"; progress: number };
}

/** Fakta satu langganan untuk "Tinjau langganan". Hanya dari catatan di aplikasi, tidak menebak pemakaian. preferCount bergantian antar kartu supaya angkanya tidak seragam. */
export function reviewFacts(bill: Bill, paid: PaymentIndex, today: string, preferCount = true): ReviewFacts {
  const mine = [...paid.values()].filter((p) => p.bill_id === bill.id);
  const next = openOccurrences(bill, paid, today)[0] ?? null;
  const yearly = yearlyCost(bill);
  const facts = { paidCount: mine.length, paidTotal: mine.reduce((s, p) => s + Number(p.amount), 0), next, yearly };
  if (next && next.daysLeft < 0) return { ...facts, headline: { value: `${-next.daysLeft} hari`, label: "lewat jatuh tempo, belum ditandai lunas", graphic: "timeline", progress: 1 } };
  if (next && next.daysLeft <= REMINDER_DAYS[0]) {
    return { ...facts, headline: { value: next.daysLeft === 0 ? "Hari ini" : `${next.daysLeft} hari`, label: next.daysLeft === 0 ? "tagihan berikutnya ditarik" : "lagi sampai tagihan berikutnya", graphic: "timeline", progress: 1 - next.daysLeft / (bill.frequency === "yearly" ? 365 : 30) } };
  }
  if (mine.length >= 2 && preferCount) return { ...facts, headline: { value: `${mine.length} kali`, label: "sudah dibayar sejak dicatat di sini", graphic: "blocks", progress: Math.min(1, mine.length / 12) } };
  return { ...facts, headline: { value: rupiahShort(yearly), label: "rupiah keluar setiap tahun", graphic: "climb", progress: 1 } };
}
