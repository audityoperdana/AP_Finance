"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Check, ChevronDown, ChevronRight, CircleCheck, Images } from "lucide-react";
import { Group, Money, PickRow } from "@/components/cards/match-rows";
import type { LimitCategory } from "@/components/home/limit-sheet";
import { InlineField, SwipeConfirm, inlineInputCls } from "@/components/ios";
import { Alert, Button } from "@/components/ui";
import { chipCategory, chipReasons, chipWindow, mergePages, pairTopups, sumChip, type ChipBrand, type ChipPage, type ChipReading, type ChipReason, type ChipRow, type Elsewhere } from "@/lib/emoney";
import { formatDate, formatNumber, parseRupiahInput, rupiah } from "@/lib/format";
import { shrinkImage } from "@/lib/shrink-image";
import { matchRows, type AppRow } from "@/lib/tagihan/match";
import { useSave } from "@/lib/use-save";
import { matchChip } from "../emoney-actions";

interface Props {
  card: { id: string; name: string; balance: number }; brand: ChipBrand;
  rows: AppRow[]; elsewhere: Elsewhere[];
  lastPayer: string | null; payers: { id: string; name: string }[]; categories: LimitCategory[];
  waiting: number; isAdmin: boolean; today: string; canScan: boolean;
}
interface Edit { on: boolean; category: string; payer: string; id: string; split: boolean }
const MAX_IMAGES = 5;
const NONE: ChipReading = { balance: null, rows: [], undated: 0 };
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const REASON: Record<ChipReason, { title: string; note: string }> = {
  spend: { title: "Pemakaian yang belum dicatat", note: "Masuk pengeluaran hari ini" },
  topup: { title: "Top up yang belum dicatat", note: "Dipindahkan dari rekening, bukan pengeluaran" },
  same: { title: "Samakan saja", note: "Lewat saldo awal. Tidak masuk laporan" },
};

export function ChipMatcher({ card, brand, rows, elsewhere, lastPayer, payers, categories, waiting, isAdmin, today, canScan }: Props) {
  const [reading, setReading] = useState<ChipReading>(NONE);
  const [real, setReal] = useState("");
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const [picked, setPicked] = useState<ChipReason | null>(null);
  const [category, setCategory] = useState("");
  const [payer, setPayer] = useState(lastPayer ?? "");
  const [restId, setRestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useSave();
  const input = useRef<HTMLInputElement>(null);

  const m = useMemo(() => matchRows(reading.rows, rows, today, chipWindow), [reading, rows, today]);
  const missing = m.missing as ChipRow[];
  const old = useMemo(() => pairTopups(m.missing as ChipRow[], elsewhere), [m, elsewhere]);
  const first = (r: ChipRow): Edit => ({
    on: true, id: crypto.randomUUID(), split: false, payer: lastPayer ?? "",
    category: (!r.credit && (rows.find((a) => a.category_id && !a.credit && same(a.description, r.description))?.category_id ?? chipCategory(r.description, categories))) || "",
  });
  const edit = (key: number, change: Partial<Edit>) => { setError(null); setEdits((all) => ({ ...all, [key]: { ...all[key], ...change } })); };

  const choose = async (files: File[]) => {
    if (!files.length) return;
    setError(null); setDone(null);
    if (files.length > MAX_IMAGES) return setError(`Pilih paling banyak ${MAX_IMAGES} tangkapan layar sekaligus.`);
    setBusy(true);
    try {
      const pages = await Promise.all(files.map(async (f) => {
        const body = new FormData();
        body.set("gambar", await shrinkImage(f), "layar.jpg");
        const res = await fetch("/api/emoney", { method: "POST", body });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json) throw new Error(json?.error ?? "Pembaca gambar tidak merespons. Coba lagi, atau ketik saldonya.");
        return json as ChipPage;
      }));
      const next = mergePages(pages, today);
      setReading(next);
      setEdits(Object.fromEntries(next.rows.map((r) => [r.key, first(r)])));
      setReal(next.balance === null ? "" : formatNumber(next.balance));
      setPicked(null); setRestId(crypto.randomUUID());
    } catch (e) { setError(e instanceof TypeError ? "Tidak ada koneksi. Coba lagi." : e instanceof Error && e.name === "Error" ? e.message : "Gambar ini tidak bisa dibuka. Coba tangkapan layar lain."); } finally { setBusy(false); }
  };

  const adds = missing.filter((r) => edits[r.key]?.on);
  const converts = (r: ChipRow) => (edits[r.key]?.split ? undefined : old.get(r.key));
  const incomplete = (r: ChipRow) => (r.credit ? !converts(r) && !edits[r.key].payer : !edits[r.key].category);
  const empty = adds.filter((r) => !r.credit && !edits[r.key].category);
  // Hari terlama di layar bisa terpotong, jadi tidak dipakai untuk menilai catatan yang berlebih.
  const oldest = reading.rows.at(-1)?.date;
  const extra = oldest ? m.extra.filter((a) => a.date > oldest) : [];

  const ready = real !== "";
  const gap = ready ? parseRupiahInput(real) - card.balance - sumChip(adds) : 0;
  const reasons = chipReasons(gap, isAdmin, rows.length === 0);
  const reason = picked && reasons.includes(picked) ? picked : reasons[0] ?? null;
  const usual = rows.find((a) => a.category_id && !a.credit)?.category_id ?? categories.find((c) => c.name === "Tol")?.id ?? "";
  const restCategory = category || (categories.some((c) => c.id === usual) ? usual : "");
  const todo = adds.length + (reason ? 1 : 0);

  const save = () => start(async () => {
    setError(null);
    if (adds.some(incomplete)) return setError("Pilih dulu kategori atau rekening untuk baris yang masih kosong.");
    try {
      const res = await matchChip({
        id: card.id, seenBalance: card.balance, real: parseRupiahInput(real),
        add: adds.map((r) => ({
          client_request_id: edits[r.key].id, date: r.date, description: r.description, amount: r.amount, credit: r.credit,
          category_id: r.credit ? null : edits[r.key].category, from_account_id: r.credit ? edits[r.key].payer || null : null, convert_id: converts(r)?.id ?? null,
        })),
        rest: reason && { reason, category_id: reason === "spend" ? restCategory || null : null, from_account_id: reason === "topup" ? payer || null : null, client_request_id: restId },
      });
      if (!res.ok) return setError(res.error);
      start(() => { setDone(res.message); setReading(NONE); setEdits({}); setReal(""); setPicked(null); setRestId(crypto.randomUUID()); }); // bersama angka barunya
    } catch { setError("Belum tersimpan. Cek sambungan internet, lalu geser lagi."); }
  });

  return (
    <div className="select-none space-y-4">{/* tanpa ini, geseran mouse ikut memilih teks dan membatalkan geseran berikutnya */}
      <div aria-live="polite">{done && <Alert tone="pos">{done}</Alert>}</div>

      <section aria-label="Saldo" className="glass space-y-3 rounded-[18px] p-4">
        <div>
          <label htmlFor="cm-real" className="text-[13px] text-ink-2">Saldo di kartu asli</label>
          <div className="flex items-baseline gap-2 border-b-2 border-ink/25 focus-within:border-brand">
            <span className="text-xl font-semibold text-ink-2" aria-hidden>Rp</span>
            <input id="cm-real" inputMode="numeric" autoComplete="off" value={real} placeholder="0" onChange={(e) => { setDone(null); setError(null); setReal(/\d/.test(e.target.value) ? formatNumber(Number(parseRupiahInput(e.target.value).toString().slice(0, 8))) : ""); }} className="num font-display block min-h-12 w-full min-w-0 bg-transparent text-[28px] font-semibold text-ink placeholder:text-ink-2/70 focus:outline-none focus-visible:outline-none" />
          </div>
          <p className="num mt-2 flex justify-between gap-3 text-[13px]"><span className="text-ink-2">Saldo di aplikasi ini</span><span className="text-ink">{rupiah(card.balance)}</span></p>
        </div>
        {canScan && (
          <>
            <input ref={input} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="Tangkapan layar saldo dan riwayat" onChange={(e) => { void choose([...(e.target.files ?? [])]); e.target.value = ""; }} />
            <Button type="button" variant={reading.rows.length || ready ? "secondary" : "primary"} className="w-full" disabled={busy || pending} onClick={() => input.current?.click()}><Images size={18} aria-hidden /> {busy ? "Membaca…" : "Isi dari tangkapan layar"}</Button>
          </>
        )}
      </section>

      <div aria-live="polite">{error && <Alert tone="neg">{error}</Alert>}</div>
      {reading.undated > 0 && <Alert tone="warn">{reading.undated} baris tidak ikut karena tanggalnya tidak jelas.</Alert>}
      {reading.rows.length > 0 && !ready && <Alert tone="warn">Saldonya belum terbaca. Ketik saldo yang tampil di aplikasi pembaca kartu.</Alert>}
      {waiting > 0 && todo > 0 && ready && <Alert tone="warn">Ada {waiting} notifikasi tentang kartu ini yang belum dicatat. <Link href="/otomatis" className="font-semibold underline underline-offset-2">Catat dulu</Link> supaya tidak dobel.</Alert>}

      {missing.length > 0 && (
        <Group title="Belum tercatat di sini" count={missing.length}>
          {empty.length > 1 && (
            <li className="flex min-h-[52px] items-center gap-3 px-4">
              <label htmlFor="cm-bulk" className="shrink-0 text-[13px] text-ink-2">Kategori {empty.length} baris kosong</label>
              <select id="cm-bulk" value="" onChange={(e) => { for (const r of empty) edit(r.key, { category: e.target.value }); }} className={inlineInputCls}><option value="">Pilih</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </li>
          )}
          {missing.map((r) => {
            const e = edits[r.key], was = converts(r);
            return e && (
              <PickRow key={r.key} row={r} on={e.on} pay={r.credit} value={r.credit ? e.payer : e.category} options={r.credit ? payers : categories}
                note={was && `Sudah tercatat sebagai pengeluaran ${was.account}, ${formatDate(was.date)}. Akan diubah menjadi transfer.`}
                onToggle={() => edit(r.key, { on: !e.on })} onPick={(v) => edit(r.key, r.credit ? { payer: v } : { category: v })} />
            );
          })}
        </Group>
      )}

      {extra.length > 0 && (
        <Group title="Tidak terlihat di kartu" count={extra.length} note="Mungkin dobel atau salah akun. Ketuk untuk memeriksa.">
          {extra.map((a) => <li key={a.id}><Link href={`/transaksi/${a.id}`} className="flex min-h-[56px] items-center gap-3 px-4 py-2"><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium text-ink">{a.description}</span><span className="num block text-xs text-ink-2">{formatDate(a.date)}</span></span><Money row={a} /><ChevronRight size={18} className="text-ink-2" aria-hidden /></Link></li>)}
        </Group>
      )}

      {m.pairs.length > 0 && (
        <details className="glass group rounded-[16px]">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 text-[15px] font-medium text-ink [&::-webkit-details-marker]:hidden"><CircleCheck size={19} className="text-pos" aria-hidden /><span className="flex-1">{m.pairs.length} transaksi sudah tercatat</span><ChevronDown size={18} className="text-ink-2 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <ul className="divide-y divide-ink/10 border-t border-ink/10">{m.pairs.map(({ bank: b, app: a }) => <li key={b.key} className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2"><span className="min-w-0"><span className="block truncate text-[15px] text-ink">{b.description}</span><span className="num block truncate text-xs text-ink-2">{formatDate(b.date)}, di sini: {a.description}</span></span><Money row={b} /></li>)}</ul>
        </details>
      )}

      {reason && (
        <section className="glass overflow-hidden rounded-[16px]">
          <fieldset>
            <legend className="sr-only">Penyebab selisih</legend>
            <p className="num flex justify-between gap-3 px-4 pb-1 pt-3 text-[15px]"><span className="text-ink-2">{adds.length ? "Sisa selisih" : "Selisih"}</span><span className={clsx("font-semibold", gap < 0 ? "text-neg" : "text-pos")}>{gap < 0 ? "−" : "+"}{rupiah(Math.abs(gap))}</span></p>
            <div className="divide-y divide-ink/10">
              {reasons.map((r) => (
                <label key={r} className="flex min-h-[52px] cursor-pointer items-center gap-3 px-4 py-1.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-brand">
                  <input type="radio" name="cm-reason" value={r} checked={reason === r} onChange={() => { setPicked(r); setError(null); }} className="sr-only" />
                  <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-ink">{r === "same" && rows.length === 0 ? "Saldo awal kartu" : REASON[r].title}</span><span className="block text-xs text-ink-2">{REASON[r].note}</span></span>
                  <Check size={20} strokeWidth={2.6} aria-hidden className={clsx("shrink-0 text-brand", reason !== r && "invisible")} />
                </label>
              ))}
            </div>
          </fieldset>
          {reason !== "same" && (
            <ul className="border-t border-ink/10">
              {reason === "spend" ? <InlineField id="cm-cat" label="Kategori"><select id="cm-cat" value={restCategory} onChange={(e) => setCategory(e.target.value)} className={inlineInputCls}><option value="">Pilih</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></InlineField>
                : <InlineField id="cm-payer" label="Dari rekening"><select id="cm-payer" value={payer} onChange={(e) => setPayer(e.target.value)} className={inlineInputCls}><option value="">Pilih</option>{payers.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></InlineField>}
            </ul>
          )}
        </section>
      )}

      {ready && (todo > 0 ? <SwipeConfirm label="Geser untuk menyamakan" doneLabel="Samakan" pending={pending} onConfirm={save} />
        : <Alert tone="pos">Saldo di sini sudah sama dengan kartu.</Alert>)}

      <Guide brand={brand} />
    </div>
  );
}

const APPS = {
  livin: "https://apps.apple.com/app/id1555414743",
  mybca: "https://apps.apple.com/id/app/mybca/id1440241902",
  ceksaldo: "https://apps.apple.com/id/app/ceksaldo-e-toll-e-money/id6800284313",
};
const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-brand underline underline-offset-2">{children}</a>;

function Guide({ brand }: { brand: ChipBrand }) {
  return (
    <details className="glass group rounded-[16px]" open>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 text-[15px] font-medium text-ink [&::-webkit-details-marker]:hidden"><span className="flex-1">Cara membaca kartu dengan iPhone</span><ChevronDown size={18} className="text-ink-2 transition-transform group-open:rotate-180" aria-hidden /></summary>
      <div className="space-y-3 border-t border-ink/10 px-4 py-3 text-[14px] leading-relaxed text-ink">
        {brand === "emoney" ? (
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Buka <Out href={APPS.livin}>Livin&apos; by Mandiri</Out>, pilih e-money, lalu tempelkan kartu ke bagian atas belakang iPhone.</li>
            <li>Ketuk <b>Lihat semua</b>. Riwayatnya sampai 10 atau 20 transaksi, tergantung versi kartu.</li>
            <li>Ambil tangkapan layar saldo dan riwayatnya, lalu unggah di sini.</li>
          </ol>
        ) : (
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Untuk saldo saja: buka <Out href={APPS.mybca}>myBCA</Out>, pilih Flazz, lalu tempelkan kartu ke bagian atas belakang iPhone.</li>
            <li>Untuk riwayat juga: pakai <Out href={APPS.ceksaldo}>CekSaldo</Out>. Versi gratisnya menampilkan 5 transaksi terakhir.</li>
            <li>Ambil tangkapan layarnya, lalu unggah di sini.</li>
          </ol>
        )}
        <p className="text-[13px] text-ink-2">{brand === "emoney" ? <>Tanpa Livin&apos;, bisa juga memakai <Out href={APPS.ceksaldo}>CekSaldo</Out>, yang bukan aplikasi bank.</> : "CekSaldo bukan aplikasi BCA."} Kartu hanya menyimpan transaksi terakhir, jadi cocokkan sebelum yang lama tertimpa.</p>
        <p className="text-[13px] text-ink-2">Tangkapan layar dibaca Google Gemini dan tidak disimpan di aplikasi ini.</p>
      </div>
    </details>
  );
}
