import type { Bill, BillPayment } from "@/lib/bills";
import { addMonths, dayMonth, daysInMonth, monthStart, rupiahShort } from "@/lib/format";

export type CycleUnit = "week" | "month";
export interface Cycle { unit: CycleUnit; count: number }
/** Kolom jadwal sebuah tagihan. cycle_* kosong = ikuti frequency yang lama. */
type Schedule = Pick<Bill, "start_month" | "frequency" | "due_day"> & Partial<Pick<Bill, "cycle_unit" | "cycle_count" | "cycle_anchor">>;

export function cycleOf(b: Pick<Bill, "frequency"> & Partial<Pick<Bill, "cycle_unit" | "cycle_count">>): Cycle {
  if (b.cycle_unit && b.cycle_count) return { unit: b.cycle_unit, count: b.cycle_count };
  return { unit: "month", count: b.frequency === "yearly" ? 12 : 1 };
}

/** "bulan", "3 bulan", "2 minggu", "tahun": dibaca setelah kata "per" atau "setiap". */
export function cycleLabel({ unit, count }: Cycle): string {
  if (unit === "month" && count % 12 === 0) return count === 12 ? "tahun" : `${count / 12} tahun`;
  const word = unit === "week" ? "minggu" : "bulan";
  return count === 1 ? word : `${count} ${word}`;
}

/** Lama satu siklus dalam hari, dibulatkan. */
export const cycleDays = ({ unit, count }: Cycle) => (unit === "week" ? count * 7 : Math.round(count * 30.4));

const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86_400_000).toISOString().slice(0, 10);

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

/** Jadwal di bulan itu (belum melihat dijeda atau tidak). Siklus mingguan bisa punya beberapa. */
export function scheduleIn(b: Schedule, monthKey: string): { period: string; date: string }[] {
  const { unit, count } = cycleOf(b);
  if (unit === "month") {
    const diff = monthIndex(monthKey) - monthIndex(b.start_month);
    return diff >= 0 && diff % count === 0 ? [{ period: monthStart(monthKey), date: dueDateIn(b.due_day, monthKey) }] : [];
  }
  const anchor = b.cycle_anchor ?? dueDateIn(b.due_day, b.start_month.slice(0, 7));
  const step = count * 7;
  const skip = Math.max(0, Math.ceil(daysBetween(anchor, monthStart(monthKey)) / step));
  const out: { period: string; date: string }[] = [];
  for (let d = addDays(anchor, skip * step); d.startsWith(monthKey); d = addDays(d, step)) out.push({ period: d, date: d });
  return out;
}

/** Apakah tagihan ini punya jadwal di bulan itu? */
export const isScheduled = (b: Schedule, monthKey: string) => scheduleIn(b, monthKey).length > 0;

/** Tanggal-tanggal tagihan berikutnya bila dimulai di tanggal itu, untuk pratinjau di formulir. */
export function previewDates(first: string, cycle: Cycle, n = 3): string[] {
  const day = Number(first.slice(8, 10)), key = first.slice(0, 7);
  return Array.from({ length: n }, (_, i) => (cycle.unit === "week" ? addDays(first, i * cycle.count * 7) : dueDateIn(day, addMonths(key, i * cycle.count))));
}

/** Jadwal yang belum dibayar masih berlaku? Saat dijeda, atau sebelum tanggal dilanjutkan, tidak ditagih. */
export function isOpen(b: Pick<Bill, "paused_at" | "active_from">, date: string): boolean {
  return !b.paused_at && !(b.active_from && date < b.active_from);
}

export type PaymentIndex = Map<string, BillPayment>;
export const indexPayments = (payments: BillPayment[]): PaymentIndex => new Map(payments.map((p) => [`${p.bill_id}:${p.period}`, p]));

function occurrence(bill: Bill, period: string, date: string, payment: BillPayment | null, today: string): Occurrence {
  const daysLeft = daysBetween(today, date);
  const status: OccurrenceStatus = payment ? "paid" : daysLeft < 0 ? "overdue" : daysLeft === 0 ? "today" : "upcoming";
  return { bill, period, date, daysLeft, status, payment, amount: Number(payment ? payment.amount : bill.amount) };
}

/** Semua tagihan satu langganan di bulan itu. Yang sudah dibayar selalu tampil, walau jadwalnya kemudian diubah atau dijeda. */
export function billOccurrencesIn(bill: Bill, paid: PaymentIndex, monthKey: string, today: string): Occurrence[] {
  const planned = scheduleIn(bill, monthKey);
  const out = planned.flatMap(({ period, date }) => {
    const payment = paid.get(`${bill.id}:${period}`) ?? null;
    return payment || isOpen(bill, date) ? [occurrence(bill, period, date, payment, today)] : [];
  });
  for (const p of paid.values()) {
    if (p.bill_id !== bill.id || !p.period.startsWith(monthKey) || planned.some((x) => x.period === p.period)) continue;
    out.push(occurrence(bill, p.period, p.period.endsWith("-01") ? dueDateIn(bill.due_day, monthKey) : p.period, p, today));
  }
  return out;
}

export function occurrencesIn(bills: Bill[], paid: PaymentIndex, monthKey: string, today: string): Occurrence[] {
  return bills.flatMap((b) => billOccurrencesIn(b, paid, monthKey, today)).sort((a, b) => a.date.localeCompare(b.date) || a.bill.name.localeCompare(b.bill.name));
}

/** Semua yang belum dibayar sejak mulai: yang terlambat, lalu satu jadwal berikutnya. */
export function openOccurrences(bill: Bill, paid: PaymentIndex, today: string): Occurrence[] {
  if (bill.paused_at) return [];
  const out: Occurrence[] = [];
  // Cukup sampai satu siklus penuh setelah hari ini (atau setelah mulai), ditambah satu yang mungkin sudah dibayar di muka.
  const last = Math.max(monthIndex(today), monthIndex(bill.start_month)) + 2 * Math.max(6, cycleOf(bill).unit === "month" ? cycleOf(bill).count : 0) + 1;
  for (let k = bill.start_month.slice(0, 7); monthIndex(k) <= last; k = addMonths(k, 1)) {
    for (const o of billOccurrencesIn(bill, paid, k, today).sort((a, b) => a.date.localeCompare(b.date))) {
      if (o.status === "paid") continue;
      out.push(o);
      if (o.status !== "overdue") return out;
    }
  }
  return out;
}

export function nextOccurrence(bill: Bill, paid: PaymentIndex, today: string): Occurrence | null {
  return openOccurrences(bill, paid, today).find((o) => o.status !== "overdue") ?? null;
}

export interface PayRowData { key: string; billId: string; period: string; date: string; name: string; brand: string | null; amount: number; sub: string; late: boolean; paymentId: string | null; accountId: string | null; liabilityId: string | null }

/**
 * Satu baris per langganan untuk daftar "perlu dibayar": yang paling lama terlambat, atau jadwal berikutnya.
 * Yang dibayar hari ini tetap tampil supaya bisa dibatalkan dengan menggeser lagi.
 */
export function payRows(bills: Bill[], paid: PaymentIndex, today: string, note: (b: Bill) => string = () => ""): PayRowData[] {
  const row = (o: Occurrence, sub: string): PayRowData => ({
    key: `${o.bill.id}:${o.period}`, billId: o.bill.id, period: o.period, date: o.date, name: o.bill.name, brand: o.bill.brand, amount: o.amount,
    sub, late: o.status === "overdue" || o.status === "today", paymentId: o.payment?.id ?? null, accountId: o.bill.pay_from_account_id, liabilityId: o.bill.liability_account_id,
  });
  return bills.flatMap((b) => {
    const open = openOccurrences(b, paid, today);
    const late = open.filter((o) => o.status === "overdue").length;
    const done = [...paid.values()].filter((p) => p.bill_id === b.id && p.paid_on === today)
      .map((p) => row(occurrence(b, p.period, p.period.endsWith("-01") ? dueDateIn(b.due_day, p.period.slice(0, 7)) : p.period, p, today), "Dibayar hari ini"));
    const first = open[0];
    if (!first || (done.length && first.status !== "overdue")) return done;
    const when = first.daysLeft <= 7 ? countdown(first.daysLeft) : dayMonth(first.date, today);
    return [...done, row(first, [late > 1 ? `${when}, ${late} tagihan` : when, note(b)].filter(Boolean).join(", "))];
  }).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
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

type Priced = Pick<Bill, "amount" | "frequency"> & Partial<Pick<Bill, "cycle_unit" | "cycle_count">>;
/** Biaya setahun: 12 bulan atau 52 minggu dibagi panjang siklusnya. */
export const yearlyCost = (b: Priced) => { const { unit, count } = cycleOf(b); return Math.round((Number(b.amount) * (unit === "week" ? 52 : 12)) / count); };
export const monthlyCost = (b: Priced) => Math.round(yearlyCost(b) / 12);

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
    return { ...facts, headline: { value: next.daysLeft === 0 ? "Hari ini" : `${next.daysLeft} hari`, label: next.daysLeft === 0 ? "tagihan berikutnya ditarik" : "lagi sampai tagihan berikutnya", graphic: "timeline", progress: 1 - next.daysLeft / cycleDays(cycleOf(bill)) } };
  }
  if (mine.length >= 2 && preferCount) return { ...facts, headline: { value: `${mine.length} kali`, label: "sudah dibayar sejak dicatat di sini", graphic: "blocks", progress: Math.min(1, mine.length / 12) } };
  return { ...facts, headline: { value: rupiahShort(yearly), label: "rupiah keluar setiap tahun", graphic: "climb", progress: 1 } };
}
