import { sumRows, type StatementRow } from "./parse";

/** Transaksi kartu di aplikasi. credit = mengurangi utang kartu. */
export interface AppRow { id: string; date: string; description: string; amount: number; credit: boolean; category_id: string | null }

const DAY = 86_400_000;
const WINDOW = 7; // hari: transaksi dan pencatatannya bisa berbeda tanggal
const gapDays = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
const alike = (a: string, b: string) => { const w = words(b); return [...words(a)].some((x) => w.has(x)) ? 0 : 0.5; };

export interface Matched {
  pairs: { bank: StatementRow; app: AppRow }[];
  /** Ada di tagihan, belum ada di aplikasi */
  missing: StatementRow[];
  /** Ada di aplikasi pada masa tagihan ini, tidak ada di tagihan */
  extra: AppRow[];
  /** Di luar tagihan ini: setelah tanggal cetak */
  later: AppRow[];
}

/** Pasangkan nominal dan arah yang sama persis, mulai dari tanggal yang paling dekat. Satu catatan hanya untuk satu baris tagihan. */
export function matchRows(bank: StatementRow[], app: AppRow[], closing: string, within: (b: StatementRow) => number = () => WINDOW): Matched {
  const options = bank.flatMap((b) => app.filter((a) => a.amount === b.amount && a.credit === b.credit && gapDays(a.date, b.date) <= within(b))
    .map((a) => ({ b, a, cost: gapDays(a.date, b.date) + alike(a.description, b.description) }))).sort((x, y) => x.cost - y.cost);
  const byBank = new Map<number, AppRow>(), taken = new Set<string>();
  for (const { b, a } of options) if (!byBank.has(b.key) && !taken.has(a.id)) { byBank.set(b.key, a); taken.add(a.id); }
  const start = bank.map((b) => b.date).sort()[0] ?? closing;
  const free = app.filter((a) => !taken.has(a.id));
  return {
    pairs: bank.filter((b) => byBank.has(b.key)).map((b) => ({ bank: b, app: byBank.get(b.key)! })),
    missing: bank.filter((b) => !byBank.has(b.key)),
    extra: free.filter((a) => a.date >= start && a.date <= closing),
    later: free.filter((a) => a.date > closing),
  };
}

/**
 * Utang menurut aplikasi pada tanggal cetak. Catatan yang tidak ada di tagihan dikeluarkan dulu:
 * dibatalkan, atau dianggap masuk tagihan berikutnya.
 */
export const debtAtClosing = (balance: number, m: Matched) => -balance - sumRows(m.extra) - sumRows(m.later);
