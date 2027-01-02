"use client";

import Link from "next/link";
import { useState } from "react";
import { useSave } from "@/lib/use-save";
import clsx from "clsx";
import { Check } from "lucide-react";
import { InlineField, SwipeConfirm, inlineInputCls } from "@/components/ios";
import { Alert, Button } from "@/components/ui";
import { matchLimit } from "@/app/(app)/kartu/limit-actions";
import { formatNumber, parseRupiahInput, rupiah } from "@/lib/format";
import { feeCategoryId, limitGap, limitReasons, looksTooBigForFee, type LimitReason } from "@/lib/limit";
import type { Account, Category } from "@/lib/types";

const box = "overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10";
const REASON: Record<LimitReason, { title: string; note: string }> = {
  fee: { title: "Bunga, denda, atau biaya", note: "Masuk pengeluaran bulan ini" },
  spend: { title: "Belanja yang belum dicatat", note: "Masuk pengeluaran, pilih kategorinya" },
  pay: { title: "Pembayaran yang belum dicatat", note: "Saldo rekening pembayarnya ikut berkurang" },
  refund: { title: "Refund atau cashback", note: "Masuk pemasukan, pilih kategorinya" },
  same: { title: "Samakan saja", note: "Mis. cicilan atau transaksi tertahan. Tidak masuk laporan" },
};
const money = (raw: string) => { const n = parseRupiahInput(raw).toString().slice(0, 12); return /\d/.test(raw) ? formatNumber(Number(n)) : ""; };

export type LimitCategory = Pick<Category, "id" | "name" | "kind">;

/** Ketik sisa limit dari aplikasi bank, pilih penyebab selisihnya, geser. Kartu di sini jadi sama dengan kartu asli. */
export function LimitMatcher({ card, payers, categories, waiting, isAdmin, onDone }: { card: Account; payers: Account[]; categories: LimitCategory[]; waiting: number; isAdmin: boolean; onDone: (message: string) => void }) {
  const [real, setReal] = useState("");
  const [limitText, setLimitText] = useState(card.credit_limit ? formatNumber(card.credit_limit) : "");
  const [picked, setPicked] = useState<LimitReason | null>(null);
  const [part, setPart] = useState<string | null>(null); // null = seluruh selisih
  const [category, setCategory] = useState("");
  const [payer, setPayer] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSave();

  const limit = parseRupiahInput(limitText), remaining = parseRupiahInput(real);
  const ready = real !== "" && limit > 0;
  const gap = ready ? limitGap({ limit, remaining, balance: card.balance }) : 0;
  const reasons = limitReasons(gap, card.opening_balance, isAdmin);
  const reason = picked && reasons.includes(picked) ? picked : reasons[0] ?? null;
  const amount = part === null ? Math.abs(gap) : parseRupiahInput(part);
  const debt = Math.max(0, -card.balance);
  const fee = feeCategoryId(categories);
  const asksCategory = reason === "spend" || reason === "refund" || (reason === "fee" && !fee);
  const options = categories.filter((c) => c.kind === (reason === "refund" ? "income" : "expense"));
  const limitChanged = limit !== (card.credit_limit ?? 0);

  const choose = (r: LimitReason) => { setPicked(r); setCategory(""); setError(null); };
  const save = () => start(async () => {
    setError(null);
    try {
      const res = await matchLimit({ id: card.id, limit, remaining, seenBalance: card.balance, reason, amount: reason ? amount : 0, category_id: asksCategory ? category || null : reason === "fee" ? fee : null, from_account_id: reason === "pay" ? payer || null : null, client_request_id: requestId });
      if (!res.ok) return setError(res.error);
      if (!res.left) return start(() => onDone(res.message)); // lembar menutup bersama angka barunya
      // Baru sebagian: sisanya bisa diberi penyebab lain.
      start(() => { setInfo(res.message); setPart(null); setPicked(null); setCategory(""); setRequestId(crypto.randomUUID()); }); // bersama angka barunya
    } catch { setError("Belum tersimpan. Cek sambungan internet, lalu geser lagi."); }
  });

  return (
    <div className="space-y-3 pt-1">
      <div className="rounded-[14px] bg-white px-4 py-3">
        <label htmlFor="lm-real" className="text-[13px] text-ink-2">Sisa limit di aplikasi bank</label>
        <div className="flex items-baseline gap-2 border-b-2 border-ink/20 focus-within:border-brand">
          <span className="text-xl font-semibold text-ink-2" aria-hidden>Rp</span>
          <input id="lm-real" inputMode="numeric" autoComplete="off" autoFocus value={real} onChange={(e) => { setReal(money(e.target.value)); setPart(null); setError(null); }} placeholder="0" className="num font-display block min-h-12 w-full min-w-0 bg-transparent text-[28px] font-semibold text-ink placeholder:text-ink-2/70 focus:outline-none focus-visible:outline-none" />
        </div>
        <dl className="num mt-2.5 space-y-1 text-[13px]">
          <div className="flex justify-between gap-3"><dt className="text-ink-2">Sisa limit di sini</dt><dd>{limit > 0 ? rupiah(limit - debt) : "Isi limit dulu"}</dd></div>
          {ready && <div className="flex justify-between gap-3" aria-live="polite"><dt className="text-ink-2">{gap > 0 ? "Utang di bank lebih besar" : gap < 0 ? "Utang di bank lebih kecil" : "Selisih"}</dt><dd className={clsx("font-semibold", gap > 0 ? "text-neg" : "text-pos")}>{gap ? rupiah(Math.abs(gap)) : "Sudah sama"}</dd></div>}
        </dl>
      </div>

      {isAdmin && (
        <ul className={box}>
          <InlineField id="lm-limit" label="Limit kartu"><input id="lm-limit" inputMode="numeric" autoComplete="off" value={limitText} onChange={(e) => { setLimitText(money(e.target.value)); setPart(null); }} placeholder="mis. 10.000.000" className={`num ${inlineInputCls}`} /></InlineField>
        </ul>
      )}

      {info && <Alert tone="pos">{info}</Alert>}
      {waiting > 0 && ready && gap !== 0 && <Alert tone="warn">Ada {waiting} notifikasi kartu ini yang belum dicatat. <Link href="/otomatis" className="font-semibold underline underline-offset-2">Catat dulu</Link> supaya tidak dobel.</Alert>}
      {ready && remaining > limit && <Alert tone="warn">Sisa limitnya lebih besar dari limit kartu. Cek lagi angkanya, kecuali Anda memang membayar lebih.</Alert>}

      {reason && (
        <>
          <fieldset>
            <legend className="mb-1.5 px-4 text-[13px] font-medium text-ink-2">Selisihnya karena</legend>
            <div className={clsx(box, "divide-y divide-ink/10")}>
              {reasons.map((r) => (
                <label key={r} className="flex min-h-[52px] cursor-pointer items-center gap-3 px-4 py-1.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-brand">
                  <input type="radio" name="lm-reason" value={r} checked={reason === r} onChange={() => choose(r)} className="sr-only" />
                  <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-ink">{REASON[r].title}</span><span className="block text-xs text-ink-2">{REASON[r].note}</span></span>
                  <Check size={20} strokeWidth={2.6} aria-hidden className={clsx("shrink-0 text-brand", reason !== r && "invisible")} />
                </label>
              ))}
            </div>
          </fieldset>
          <ul className={box}>
            <InlineField id="lm-amount" label="Jumlah"><input id="lm-amount" inputMode="numeric" autoComplete="off" value={part ?? formatNumber(Math.abs(gap))} onChange={(e) => setPart(money(e.target.value))} className={`num ${inlineInputCls}`} /></InlineField>
            {asksCategory && <InlineField id="lm-cat" label="Kategori"><select id="lm-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={inlineInputCls}><option value="">Pilih</option>{options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></InlineField>}
            {reason === "pay" && <InlineField id="lm-payer" label="Dibayar dari"><select id="lm-payer" value={payer} onChange={(e) => setPayer(e.target.value)} className={inlineInputCls}><option value="">Pilih</option>{payers.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></InlineField>}
          </ul>
          {amount < Math.abs(gap) ? <p className="px-4 text-xs text-ink-2">Sisa selisih {rupiah(Math.abs(gap) - amount)} bisa diberi penyebab lain setelah ini.</p>
            : reason === "fee" && looksTooBigForFee(amount, debt) && <p className="px-4 text-xs text-warn">Cukup besar untuk bunga dan denda. Cek dulu kalau ada belanja yang terlewat.</p>}
        </>
      )}

      <div aria-live="polite">{error && <Alert tone="neg">{error}</Alert>}</div>
      {reason ? <SwipeConfirm label="Geser untuk menyamakan" doneLabel="Samakan" pending={pending} onConfirm={save} />
        : ready && <Button type="button" className="w-full" disabled={pending} onClick={limitChanged ? save : () => onDone("Sisa limit sudah sama dengan kartu asli.")}>{pending ? "Menyimpan…" : limitChanged ? "Simpan limit" : "Selesai"}</Button>}
    </div>
  );
}
