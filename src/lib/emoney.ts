import { guessCategory } from "./notifikasi/parse";
import type { StatementRow } from "./tagihan/parse";

// Kartu uang elektronik: saldonya ada di chip. Safari di iPhone tidak bisa membaca NFC, jadi isinya datang
// dari tangkapan layar aplikasi yang bisa (Livin', myBCA, CekSaldo) atau diketik.

export const CHIP_CARDS = { emoney: "Mandiri e-money", flazz: "Flazz" } as const;
export type ChipBrand = keyof typeof CHIP_CARDS;

/** Jenis kartu dari logonya; bila belum dipilih, dari namanya ("Flazz Ayah", "E-Money Mandiri"). */
export function chipBrand(a: { kind: string; brand: string | null; name: string }): ChipBrand | null {
  if (a.kind !== "e_wallet") return null;
  if (a.brand) return a.brand in CHIP_CARDS ? (a.brand as ChipBrand) : null;
  return /flazz/i.test(a.name) ? "flazz" : /\be[- ]?money\b/i.test(a.name) ? "emoney" : null;
}
export const isChipCard = (a: { kind: string; brand: string | null; name: string }) => chipBrand(a) !== null;

/** Hasil baca satu tangkapan layar */
export interface ChipPage {
  balance: number | null;
  rows: { date: string | null; time: string | null; description: string; amount: number; credit: boolean; after: number | null }[];
}
export interface ChipRow extends StatementRow { time: string | null }
export interface ChipReading {
  /** null = tidak terlihat, atau tangkapan layarnya saling berbeda */
  balance: number | null;
  rows: ChipRow[];
  /** Baris tanpa tanggal yang jelas, tidak ikut dicatat */
  undated: number;
}

/**
 * Gabungkan beberapa tangkapan layar. Riwayat yang digulir biasanya tumpang tindih, jadi baris yang sama di gambar lain
 * dihitung sekali; baris kembar di dalam satu gambar tetap dua (dua kali lewat gerbang tol yang sama).
 */
export function mergePages(pages: ChipPage[], today: string): ChipReading {
  const kept = new Map<string, Omit<ChipRow, "key">[]>();
  let undated = 0;
  for (const p of pages) {
    const here = new Map<string, Omit<ChipRow, "key">[]>();
    for (const r of p.rows) {
      if (!r.date || r.date > today) { undated++; continue; }
      const sig = [r.date, r.time, r.amount, r.credit, r.after].join("|");
      here.set(sig, [...(here.get(sig) ?? []), { date: r.date, time: r.time, description: r.description, amount: r.amount, credit: r.credit, card: null }]);
    }
    for (const [sig, rows] of here) if (rows.length > (kept.get(sig)?.length ?? 0)) kept.set(sig, rows);
  }
  const balances = new Set(pages.map((p) => p.balance).filter((b) => b !== null));
  const rows = [...kept.values()].flat().sort((a, b) => `${b.date} ${b.time ?? ""}`.localeCompare(`${a.date} ${a.time ?? ""}`));
  return { balance: balances.size === 1 ? [...balances][0] : null, rows: rows.map((r, key) => ({ ...r, key })), undated };
}

/** Tol dan parkir dipotong saat itu juga; top up sering baru masuk ke kartu beberapa hari setelah dibayar. */
export const chipWindow = (r: { credit: boolean }) => (r.credit ? 7 : 1);

/** Perubahan saldo kartu dari baris-baris ini */
export const sumChip = (rows: { amount: number; credit: boolean }[]) => rows.reduce((n, r) => n + (r.credit ? r.amount : -r.amount), 0);

const PLACES: [RegExp, string][] = [
  [/\b(parkir|parking|secure ?park\w*|sky ?park\w*|centre ?park\w*)\b/i, "Parkir"],
  [/\b(gt|gerbang|tol|toll|e-?toll|jasa ?marga|jalan ?tol)\b/i, "Tol"],
  [/\b(mrt|lrt|krl|kci|commuter\w*|trans ?jakarta|tj|busway|halte|stasiun|damri)\b/i, "Transportasi Umum"],
];
export function chipCategory(description: string, categories: { id: string; name: string; kind: "income" | "expense" }[]): string | null {
  const name = PLACES.find(([re]) => re.test(description))?.[1];
  return (name && categories.find((c) => c.kind === "expense" && c.name === name)?.id) || guessCategory(description, "expense", categories);
}

export interface Elsewhere { id: string; date: string; amount: number; description: string; account: string }

/** Pengeluaran lama yang sebenarnya top up kartu ini. Top up dompet lain tidak ikut. */
export function looksLikeTopup(description: string, brand: ChipBrand): boolean {
  if (brand === "flazz" ? /\be[- ]?money\b/i.test(description) : /flazz/i.test(description)) return false;
  if (/flazz|\be[- ]?money\b|\be[- ]?toll?\b/i.test(description)) return true;
  return /\b(top ?up|isi saldo|isi ulang)\b/i.test(description) && !/go-?pay|gojek|ovo|dana|shopee|linkaja|grab|brizzi|tapcash|steam|game|diamond|pulsa|paket|kuota|token|pln|listrik/i.test(description);
}

/** Pasangkan top up di kartu dengan pengeluaran yang sudah terlanjur dicatat. Satu catatan hanya untuk satu top up. */
export function pairTopups(rows: ChipRow[], elsewhere: Elsewhere[]): Map<number, Elsewhere> {
  const gap = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
  const out = new Map<number, Elsewhere>(), taken = new Set<string>();
  const options = rows.filter((r) => r.credit).flatMap((r) => elsewhere.filter((e) => e.amount === r.amount && gap(e.date, r.date) <= chipWindow(r)).map((e) => ({ r, e }))).sort((x, y) => gap(x.e.date, x.r.date) - gap(y.e.date, y.r.date));
  for (const { r, e } of options) if (!out.has(r.key) && !taken.has(e.id)) { out.set(r.key, e); taken.add(e.id); }
  return out;
}

/** Penyebab sisa selisih setelah riwayat dicatat. gap = saldo di kartu dikurangi saldo di sini. */
export type ChipReason = "spend" | "topup" | "same";
export function chipReasons(gap: number, isAdmin: boolean, fresh: boolean): ChipReason[] {
  if (!gap) return [];
  const own: ChipReason = gap < 0 ? "spend" : "topup";
  return !isAdmin ? [own] : fresh ? ["same", own] : [own, "same"]; // kartu yang baru didaftarkan: selisihnya saldo awal
}
