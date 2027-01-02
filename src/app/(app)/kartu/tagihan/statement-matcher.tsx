"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useSave } from "@/lib/use-save";
import clsx from "clsx";
import { Check, ChevronDown, CircleCheck, FileText, LockKeyhole, Plus } from "lucide-react";
import { Segmented, SwipeConfirm, SwipeRow, inlineInputCls } from "@/components/ios";
import { Alert, Button } from "@/components/ui";
import { formatDate, formatNumber, parseRupiahInput, rupiah } from "@/lib/format";
import { feeCategoryId, shiftedOpening } from "@/lib/limit";
import { guessCategory } from "@/lib/notifikasi/parse";
import { debtAtClosing, matchRows, type AppRow } from "@/lib/tagihan/match";
import { isFee, isPayment, maskLayout, readStatement, sumRows, type Line, type Statement, type StatementRow } from "@/lib/tagihan/parse";
import { readPdf } from "@/lib/tagihan/pdf";
import type { LimitCategory } from "@/components/home/limit-sheet";
import { applyStatement } from "../limit-actions";

interface Props {
  card: { id: string; name: string; last4: string | null; balance: number; opening: number; limit: number | null };
  rows: AppRow[];
  /** Diisi bila catatan yang dimuat terpotong: tagihan sebelum tanggal ini tidak bisa dicocokkan */
  oldest: string | null;
  lastPayer: string | null; payers: { id: string; name: string }[]; categories: LimitCategory[]; waiting: number; isAdmin: boolean; today: string;
}
const WHY = {
  wrong_password: "Kata sandinya belum cocok. Coba lagi.",
  no_text: "PDF ini berupa gambar, jadi tulisannya tidak bisa dibaca. Pakai PDF asli dari email atau aplikasi bank.",
  broken: "File ini tidak bisa dibuka. Pastikan filenya PDF tagihan dari bank.",
};
const sameText = (a: string, b: string) => a.toLowerCase().replace(/[^a-z]/g, "") === b.toLowerCase().replace(/[^a-z]/g, "");

export function StatementMatcher(props: Props) {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [file, setFile] = useState<{ name: string; data: ArrayBuffer } | null>(null);
  const [password, setPassword] = useState("");
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const statement = useMemo(() => (lines ? readStatement(lines, props.today) : null), [lines, props.today]);

  const open = async (f: { name: string; data: ArrayBuffer }, pass?: string) => {
    setBusy(true); setError(null);
    try {
      const res = await readPdf(f.data, pass);
      if (res.ok) { setLines(res.lines); setPassword(""); setLocked(false); setFile({ name: f.name, data: new ArrayBuffer(0) }); return; }
      if (res.why === "password") return setLocked(true);
      setError(WHY[res.why]);
    } catch { setError("Pembaca PDF belum termuat. Cek sambungan internet, lalu coba lagi."); } finally { setBusy(false); }
  };
  const choose = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 20_000_000) return setError("File lebih dari 20 MB. Tagihan kartu biasanya jauh lebih kecil.");
    const next = { name: f.name, data: await f.arrayBuffer() };
    setFile(next); setLocked(false); setPassword(""); setLines(null);
    await open(next);
  };
  const picker = <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label="File PDF tagihan" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />;

  if (statement && file) return <>{picker}<Result key={file.name + lines!.length} {...props} statement={statement} lines={lines!} onAgain={() => input.current?.click()} /></>;
  return (
    <div className="glass space-y-4 rounded-[18px] p-4">
      {picker}
      {locked && file ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void open(file, password); }}>
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ink"><LockKeyhole size={18} aria-hidden /><span className="min-w-0 truncate">{file.name}</span></p>
          <div>
            <label htmlFor="st-pass" className="mb-1.5 block text-sm font-semibold text-ink">Kata sandi PDF</label>
            <input id="st-pass" type="password" autoComplete="off" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
            <p className="mt-1.5 text-xs text-ink-2">Aturan kata sandinya ada di email tagihan dari bank.</p>
          </div>
          <Button type="submit" className="w-full" disabled={busy || !password}>{busy ? "Membuka…" : "Buka tagihan"}</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => input.current?.click()}>Pilih file lain</Button>
        </form>
      ) : (
        <Button type="button" className="w-full" disabled={busy} onClick={() => input.current?.click()}><FileText size={18} aria-hidden /> {busy ? "Membaca…" : "Pilih PDF tagihan"}</Button>
      )}
      <div aria-live="polite">{error && <Alert tone="neg">{error}</Alert>}</div>
      <p className="text-xs leading-relaxed text-ink-2">PDF dibuka di perangkat ini saja. File dan kata sandinya tidak dikirim dan tidak disimpan. Yang masuk ke aplikasi hanya transaksi yang Anda setujui.</p>
    </div>
  );
}

interface Edit { on: boolean; category: string; payer: string; id: string }

function Result({ card, rows, oldest, lastPayer, payers, categories, waiting, isAdmin, today, statement, lines, onAgain }: Props & { statement: Statement; lines: Line[]; onAgain: () => void }) {
  const many = statement.cards.length > 1;
  const [which, setWhich] = useState<string>(many && card.last4 && statement.cards.includes(card.last4) ? card.last4 : "semua");
  const whole = which === "semua";
  const bank = useMemo(() => (whole ? statement.rows : statement.rows.filter((r) => r.card === which)), [whole, which, statement]);
  const closing = statement.date ?? today;
  const [typed, setTyped] = useState<Record<string, string>>({});
  const totalText = typed[which] ?? (whole && statement.total !== null ? formatNumber(statement.total) : "");
  const total = totalText === "" ? null : whole && typed[which] === undefined ? statement.total! : parseRupiahInput(totalText);
  const m = useMemo(() => matchRows(bank, rows, closing), [bank, rows, closing]);

  const fee = feeCategoryId(categories);
  const first = (r: StatementRow): Edit => {
    const kind = r.credit ? "income" : "expense";
    const before = rows.find((a) => a.category_id && a.credit === r.credit && sameText(a.description, r.description))?.category_id;
    const category = before ?? (!r.credit && isFee(r.description) ? fee : null) ?? guessCategory(r.description, kind, categories) ?? (r.credit ? categories.find((c) => c.kind === "income" && c.name === "Pemasukan Lainnya")?.id : null) ?? "";
    return { on: true, category, payer: lastPayer && payers.some((p) => p.id === lastPayer) ? lastPayer : "", id: crypto.randomUUID() };
  };
  const [edits, setEdits] = useState<Record<number, Edit>>(() => Object.fromEntries(statement.rows.map((r) => [r.key, first(r)])));
  const [error, setError] = useState<string | null>(null);
  const edit = (key: number, change: Partial<Edit>) => { setError(null); setEdits((all) => ({ ...all, [key]: { ...all[key], ...change } })); };
  const [cancel, setCancel] = useState<Set<string>>(new Set());
  const [adjust, setAdjust] = useState(statement.balanced);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useSave();

  const payment = (r: StatementRow) => r.credit && isPayment(r.description);
  const adds = m.missing.filter((r) => edits[r.key].on);
  const empty = adds.filter((r) => !payment(r) && !r.credit && !edits[r.key].category);
  const incomplete = adds.some((r) => (payment(r) ? !edits[r.key].payer : !edits[r.key].category));
  const gone = m.extra.filter((a) => cancel.has(a.id));
  const kept = m.extra.filter((a) => !cancel.has(a.id));
  const debt = debtAtClosing(card.balance, m);
  const residual = total === null ? 0 : total - debt - sumRows(adds);
  const canShift = isAdmin && shiftedOpening(card.opening, residual) !== null;
  const shift = adjust && canShift ? residual : 0;
  const left = residual - shift;
  const todo = adds.length + gone.length + (shift ? 1 : 0);
  const after = card.balance - sumRows(adds) + sumRows(gone) - shift;
  const expense = categories.filter((c) => c.kind === "expense"), income = categories.filter((c) => c.kind === "income");

  const save = () => start(async () => {
    setError(null);
    if (incomplete) return setError("Pilih dulu kategori atau rekening pembayar untuk baris yang masih kosong.");
    try {
      const res = await applyStatement({
        id: card.id, seenBalance: card.balance, cancel: gone.map((a) => a.id), shift,
        add: adds.map((r) => ({ client_request_id: edits[r.key].id, date: r.date, description: r.description, amount: r.amount, kind: payment(r) ? "payment" : r.credit ? "income" : "expense", category_id: payment(r) ? null : edits[r.key].category, from_account_id: payment(r) ? edits[r.key].payer : null })),
      });
      if (!res.ok) setError(res.error);
    } catch { setError("Belum tersimpan. Cek sambungan internet, lalu geser lagi."); }
  });
  const copyLayout = async () => { await navigator.clipboard.writeText(maskLayout(lines)); setCopied(true); };
  const helper = (
    <button type="button" onClick={copyLayout} className="min-h-11 text-sm font-semibold text-on-canvas underline underline-offset-4">{copied ? "Susunan tersalin, tempel di chat" : "Salin susunan PDF, isinya disamarkan"}</button>
  );

  if (!statement.rows.length) return (
    <div className="space-y-3">
      <Alert tone="warn" title="Belum ada transaksi yang terbaca">Susunan tagihan bank ini belum dikenal. Salin susunannya (angka dan nama disamarkan) dan kirim di chat supaya pembacanya bisa disesuaikan.</Alert>
      <div className="flex flex-wrap items-center gap-x-5">{helper}<button type="button" onClick={onAgain} className="min-h-11 text-sm font-semibold text-on-canvas">Pilih file lain</button></div>
    </div>
  );

  return (
    <div className="select-none space-y-4">{/* tanpa ini, geseran mouse ikut memilih teks dan membatalkan geseran berikutnya */}
      {many && <Segmented label="Kartu di tagihan ini" value={which} onChange={setWhich} options={[...statement.cards.slice(0, 4).map((c) => ({ value: c, label: `•${c}` })), { value: "semua", label: "Semua" }]} />}

      <section aria-label="Perbandingan" className="glass rounded-[18px] p-4">
        <dl className="num space-y-2 text-[15px]">
          <div className="flex items-center justify-between gap-3">
            <dt className="shrink-0 text-ink-2"><label htmlFor="st-total">Tagihan bank</label></dt>
            <dd className="flex min-w-0 items-center gap-1 font-semibold text-ink"><span aria-hidden>Rp</span><input id="st-total" inputMode="numeric" value={totalText} placeholder="Isi totalnya" onChange={(e) => setTyped({ ...typed, [which]: /\d/.test(e.target.value) ? formatNumber(parseRupiahInput(e.target.value)) : "" })} className="num min-h-11 w-32 min-w-0 border-b border-ink/25 bg-transparent text-right font-semibold" /></dd>
          </div>
          <div className="flex justify-between gap-3"><dt className="text-ink-2">Di sini, per {formatDate(closing)}</dt><dd className="whitespace-nowrap font-semibold text-ink">{rupiah(debt)}</dd></div>
          {total !== null && <div className="flex justify-between gap-3 border-t border-ink/10 pt-2"><dt className="text-ink-2">Selisih</dt><dd className={clsx("font-semibold", total === debt ? "text-pos" : "text-neg")}>{total === debt ? "Sama" : rupiah(Math.abs(total - debt))}</dd></div>}
        </dl>
      </section>

      {oldest && bank.some((r) => r.date <= oldest) && <Alert tone="warn">Tagihan ini terlalu lama. Catatan sebelum {formatDate(oldest)} tidak ikut dimuat, jadi hasilnya bisa keliru.</Alert>}
      {whole && !statement.balanced && <Alert tone="warn" title="Periksa barisnya dulu">{statement.total === null || statement.previous === null ? "Total tagihan atau tagihan bulan lalu tidak ditemukan di PDF, jadi kelengkapan barisnya belum bisa dipastikan." : "Jumlah transaksi yang terbaca belum sama dengan total tagihan. Mungkin ada baris yang terlewat."}</Alert>}
      {waiting > 0 && m.missing.length > 0 && <Alert tone="warn">Ada {waiting} notifikasi kartu ini yang belum dicatat. <Link href="/otomatis" className="font-semibold underline underline-offset-2">Catat dulu</Link> supaya tidak dobel.</Alert>}

      {m.missing.length > 0 && (
        <Group title="Belum tercatat di sini" count={m.missing.length} sum={sumRows(adds)}>
          {empty.length > 1 && (
            <li className="flex min-h-[52px] items-center gap-3 px-4">
              <label htmlFor="st-bulk" className="shrink-0 text-[13px] text-ink-2">Kategori {empty.length} baris kosong</label>
              <select id="st-bulk" value="" onChange={(e) => { const category = e.target.value; setError(null); setEdits((all) => ({ ...all, ...Object.fromEntries(empty.map((r) => [r.key, { ...all[r.key], category }])) })); }} className={inlineInputCls}><option value="">Pilih</option>{expense.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </li>
          )}
          {m.missing.map((r) => {
            const e = edits[r.key], pay = payment(r), value = pay ? e.payer : e.category;
            return (
              <li key={r.key} className={clsx("flex items-start gap-3 py-2 pl-2 pr-4", !e.on && "opacity-70")}>
                <button type="button" role="checkbox" aria-checked={e.on} aria-label={`Catat ${r.description}`} onClick={() => edit(r.key, { on: !e.on })} className="grid size-11 shrink-0 place-items-center"><span className={clsx("grid size-6 place-items-center rounded-[7px] border-2", e.on ? "border-brand bg-brand text-white" : "border-ink/40")}>{e.on && <Check size={16} strokeWidth={3} aria-hidden />}</span></button>
                <div className="min-w-0 flex-1 pt-1">
                  <div className="flex justify-between gap-3"><span className={clsx("min-w-0 truncate text-[15px] font-medium text-ink", !e.on && "line-through")}>{r.description}</span><Money row={r} /></div>
                  <div className="flex items-center justify-between gap-3"><span className="num shrink-0 text-xs text-ink-2">{formatDate(r.date)}</span>
                    {e.on && <select aria-label={`${pay ? "Dibayar dari" : "Kategori"}, ${r.description}`} value={value} onChange={(ev) => edit(r.key, pay ? { payer: ev.target.value } : { category: ev.target.value })} className={clsx("min-h-11 min-w-0 max-w-[65%] truncate bg-transparent text-right text-[13px] font-medium", value ? "text-ink-2" : "text-warn")}>
                      <option value="">{pay ? "Dibayar dari?" : "Pilih kategori"}</option>
                      {pay ? payers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>) : (r.credit ? income : expense).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>}
                  </div>
                </div>
              </li>
            );
          })}
        </Group>
      )}

      {m.extra.length > 0 && (
        <Group title="Hanya ada di sini" count={m.extra.length} note="Geser kanan untuk membatalkan yang dobel atau salah. Yang dibiarkan dianggap masuk tagihan berikutnya.">
          {m.extra.map((a) => {
            const off = cancel.has(a.id);
            return (
              <SwipeRow key={a.id} label={a.description} commit={{ label: off ? "Pakai lagi" : "Batalkan", tone: off ? "done" : "undo", onCommit: () => setCancel((s) => { const n = new Set(s); if (!n.delete(a.id)) n.add(a.id); return n; }) }}>
                <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2"><span className="min-w-0"><span className={clsx("block truncate text-[15px] font-medium", off ? "text-ink-2 line-through" : "text-ink")}>{a.description}</span><span className="num block text-xs text-ink-2">{formatDate(a.date)}{off && ", akan dibatalkan"}</span></span><Money row={a} /></div>
              </SwipeRow>
            );
          })}
        </Group>
      )}

      {m.pairs.length > 0 && (
        <details className="glass group rounded-[16px]">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 text-[15px] font-medium text-ink [&::-webkit-details-marker]:hidden"><CircleCheck size={19} className="text-pos" aria-hidden /><span className="flex-1">{m.pairs.length} transaksi sudah cocok</span><ChevronDown size={18} className="text-ink-2 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <ul className="divide-y divide-ink/10 border-t border-ink/10">{m.pairs.map(({ bank: b, app: a }) => <li key={b.key} className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2"><span className="min-w-0"><span className="block truncate text-[15px] text-ink">{b.description}</span><span className="num block truncate text-xs text-ink-2">{formatDate(b.date)}, di sini: {a.description}</span></span><Money row={b} /></li>)}</ul>
        </details>
      )}

      {total !== null && residual !== 0 && (canShift ? (
        <button type="button" role="checkbox" aria-checked={adjust} onClick={() => setAdjust(!adjust)} className="glass flex min-h-[60px] w-full items-center gap-3 rounded-[16px] px-4 py-2 text-left">
          <span className={clsx("grid size-6 shrink-0 place-items-center rounded-[7px] border-2", adjust ? "border-brand bg-brand text-white" : "border-ink/40")}>{adjust && <Check size={16} strokeWidth={3} aria-hidden />}</span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-ink">Selisih bulan lalu</span><span className="block text-xs text-ink-2">Disamakan lewat saldo awal</span></span>
          <span className="num text-[15px] font-semibold text-ink">{rupiah(Math.abs(residual))}</span>
        </button>
      ) : <Alert tone="warn">Masih ada selisih {rupiah(Math.abs(residual))} dari sebelum tagihan ini.{!isAdmin && " Administrator bisa menyamakannya."}</Alert>)}

      <div aria-live="polite">{error && <Alert tone="neg">{error}</Alert>}</div>
      {todo > 0 ? (
        <div className="space-y-2">
          <SwipeConfirm label={total !== null && left === 0 ? "Geser untuk menyamakan" : `Geser untuk menyimpan ${todo} perubahan`} doneLabel="Simpan" pending={pending} onConfirm={save} />
          <p className="num px-1 text-center text-[13px] text-on-canvas-2">{total !== null && (left === 0 ? "Hasilnya sama dengan tagihan bank. " : `Masih selisih ${rupiah(Math.abs(left))}. `)}Utang kartu hari ini menjadi {rupiah(Math.max(0, -after))}{card.limit ? `, sisa limit ${rupiah(card.limit + Math.min(0, after))}` : ""}.</p>
        </div>
      ) : total !== null && left === 0 && (
        <Alert tone="pos" title="Sama dengan tagihan bank">{kept.length + m.later.length > 0 ? `${kept.length + m.later.length} transaksi lain menunggu tagihan berikutnya.` : "Semua transaksi sudah cocok."}{card.limit ? ` Sisa limit sekarang ${rupiah(card.limit + Math.min(0, card.balance))}.` : ""}</Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-5">
        <button type="button" onClick={onAgain} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-on-canvas"><Plus size={16} aria-hidden /> PDF lain</button>
        {!statement.balanced && helper}
      </div>
    </div>
  );
}

function Group({ title, count, sum, note, children }: { title: string; count: number; sum?: number; note?: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-1.5 flex items-center justify-between gap-3 px-1"><h2 className="text-[15px] font-semibold text-on-canvas">{title} <span className="num font-normal text-on-canvas-2">{count}</span></h2>{sum !== undefined && <span className="num text-sm text-on-canvas-2">{sum < 0 ? "−" : ""}{rupiah(Math.abs(sum))}</span>}</div>
      <ul className="glass divide-y divide-ink/10 overflow-hidden rounded-[16px]">{children}</ul>
      {note && <p className="mt-1.5 px-1 text-xs text-on-canvas-2">{note}</p>}
    </section>
  );
}

const Money = ({ row }: { row: { amount: number; credit: boolean } }) => <span className={clsx("num shrink-0 text-[15px] font-semibold", row.credit ? "text-pos" : "text-ink")}>{row.credit ? "+" : "−"}{rupiah(row.amount)}</span>;
