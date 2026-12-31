import type { Bill } from "@/lib/bills";
import { formatDate, rupiah } from "@/lib/format";
import { REMINDER_DAYS, countdown, openOccurrences, type Occurrence, type PaymentIndex } from "@/lib/subscriptions";

/** Pengingat yang harus dikirim hari ini: tepat H-7, H-3, dan H-1, hanya yang belum dibayar dan tidak dijeda. */
export function dueReminders(bills: Bill[], paid: PaymentIndex, today: string): Occurrence[] {
  return bills.flatMap((b) => openOccurrences(b, paid, today)).filter((o) => (REMINDER_DAYS as readonly number[]).includes(o.daysLeft));
}

export function reminderText(o: Occurrence, accountName: string | null): { title: string; body: string } {
  return {
    title: `${o.bill.name} jatuh tempo ${countdown(o.daysLeft).toLowerCase()}`,
    body: accountName ? `${rupiah(o.amount)} akan ditarik dari ${accountName} pada ${formatDate(o.date)}.` : `${rupiah(o.amount)} pada ${formatDate(o.date)}.`,
  };
}
