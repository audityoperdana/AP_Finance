import type { Category } from "@/lib/types";

/** Penyebab selisih antara sisa limit di aplikasi bank dan di sini. */
export type LimitReason = "fee" | "spend" | "pay" | "refund" | "same";

/**
 * Selisih utang: positif = utang di bank lebih besar dari catatan di sini, negatif = lebih kecil.
 * balance bertanda seperti di tabel akun: utang = negatif.
 */
export function limitGap({ limit, remaining, balance }: { limit: number; remaining: number; balance: number }): number {
  // Bank menulis 0 juga saat pemakaian melewati limit, jadi kelebihannya tidak bisa dihitung.
  if (remaining === 0 && -balance >= limit) return 0;
  return limit - remaining + balance;
}

/** Saldo awal baru bila selisih hanya disamakan. null = tidak bisa, karena saldo awal kartu kredit tidak boleh di atas 0. */
export function shiftedOpening(opening: number, signedAmount: number): number | null {
  const next = opening - signedAmount;
  return next > 0 ? null : next;
}

/** Penyebab yang masuk akal untuk arah selisihnya. "Samakan saja" mengubah saldo awal, jadi hanya untuk administrator. */
export function limitReasons(gap: number, opening: number, isAdmin: boolean): LimitReason[] {
  if (!gap) return [];
  const same: LimitReason[] = isAdmin && shiftedOpening(opening, gap) !== null ? ["same"] : [];
  return gap > 0 ? ["fee", "spend", ...same] : ["pay", "refund", ...same];
}

/** Bunga dan denda jarang sebesar ini. Lebih besar = mungkin ada belanja yang terlewat. */
export function looksTooBigForFee(amount: number, debt: number): boolean {
  return amount > Math.max(250_000, debt * 0.1);
}

export function feeCategoryId(categories: Pick<Category, "id" | "name" | "kind">[]): string | null {
  const own = categories.filter((c) => c.kind === "expense");
  return (own.find((c) => c.name === "Bunga & Biaya Kartu Kredit") ?? own.find((c) => /bunga|denda/i.test(c.name)))?.id ?? null;
}
