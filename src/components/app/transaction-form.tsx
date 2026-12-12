"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { categoryIcon, groupTone } from "@/lib/category-icons";
import { Alert, Button, Input, Label, Select } from "@/components/ui";
import { createTransaction, updateTransaction, type ActionResult } from "@/app/(app)/actions";
import { formatNumber, parseRupiahInput, rupiah, todayJakarta } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, PAYMENT_METHOD_LABEL, TXN_TYPE_LABEL, type Account, type Category, type Member, type Transaction, type TxnType } from "@/lib/types";

const LAST_ACCOUNT_KEY = "kk:last-account";

export interface TxnFormProps {
  accounts: Account[];
  categories: Category[];
  members: Member[];
  currentUserId: string;
  initial?: Transaction;
  defaultType?: TxnType;
  onSaved?: () => void;
  autoFocus?: boolean;
  frequentCategoryIds?: string[];
}

export function TransactionForm({ accounts, categories, members, currentUserId, initial, defaultType = "expense", onSaved, autoFocus, frequentCategoryIds = [] }: TxnFormProps) {
  const editing = !!initial;
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(editing ? updateTransaction : createTransaction, undefined);

  const [type, setType] = useState<TxnType>(initial?.type ?? defaultType);
  const [amountText, setAmountText] = useState(initial ? formatNumber(initial.amount) : "");
  const [categoryId, setCategoryId] = useState<string>(initial?.category_id ?? "");
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived_at || a.id === initial?.account_id || a.id === initial?.to_account_id), [accounts, initial]);
  const [accountId, setAccountId] = useState<string>(initial?.account_id ?? "");
  const [toAccountId, setToAccountId] = useState<string>(initial?.to_account_id ?? "");
  const [date, setDate] = useState(initial?.occurred_on ?? todayJakarta());
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmDup, setConfirmDup] = useState(false);
  const [showAllCats, setShowAllCats] = useState(false);

  // Akun default = terakhir dipakai di perangkat ini
  useEffect(() => {
    if (initial || accountId) return;
    const last = localStorage.getItem(LAST_ACCOUNT_KEY);
    const pick = activeAccounts.find((a) => a.id === last) ?? activeAccounts.find((a) => a.kind === "cash" || a.kind === "bank") ?? activeAccounts[0];
    if (pick) setAccountId(pick.id);
  }, [activeAccounts, accountId, initial]);

  useEffect(() => {
    if (state?.ok) {
      if (!editing) {
        localStorage.setItem(LAST_ACCOUNT_KEY, accountId);
        setAmountText("");
        setCategoryId("");
        setConfirmDup(false);
        setRequestId(crypto.randomUUID());
      }
      onSaved?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const cats = categories.filter((c) => c.kind === type && (!c.archived_at || c.id === initial?.category_id));
  const groups = useMemo(() => {
    const m = new Map<string, Category[]>();
    for (const c of cats) m.set(c.group_name, [...(m.get(c.group_name) ?? []), c]);
    return [...m.entries()];
  }, [cats]);

  const amount = parseRupiahInput(amountText);

  // 8 kategori tersering untuk jenis ini; dilengkapi urutan bawaan bila riwayat masih sedikit
  const quickCats = useMemo(() => {
    const byFreq = frequentCategoryIds.map((id) => cats.find((c) => c.id === id)).filter((c): c is Category => !!c);
    const rest = cats.filter((c) => !byFreq.includes(c));
    const list = [...byFreq, ...rest].slice(0, 8);
    const selected = cats.find((c) => c.id === categoryId);
    if (selected && !list.includes(selected)) list[list.length - 1] = selected;
    return list;
  }, [cats, frequentCategoryIds, categoryId]);

  const chip = (c: Category, big = false) => {
    const Icon = categoryIcon(c.name, c.group_name);
    const tone = groupTone(c.group_name);
    const on = categoryId === c.id;
    return (
      <button
        key={c.id}
        type="button"
        aria-pressed={on}
        onClick={() => setCategoryId(c.id)}
        className={clsx(
          big ? "flex h-[84px] flex-col items-center justify-start gap-1.5 rounded-[14px] px-0.5 pt-1.5 text-center text-[11px] font-medium leading-tight" : "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm",
          big ? (on ? "bg-brand-soft text-brand" : "text-ink") : on ? "bg-brand text-white" : "bg-white text-ink ring-1 ring-ink/10",
        )}
      >
        <span className={clsx("grid shrink-0 place-items-center rounded-full", big ? "size-11" : "size-6", big && on && "bg-brand text-white ring-2 ring-brand ring-offset-2")} style={on && big ? undefined : on ? undefined : { background: tone.bg, color: tone.fg }} aria-hidden>
          <Icon size={big ? 20 : 13} />
        </span>
        <span className={clsx(big && "line-clamp-2 w-full")}>{c.name}</span>
      </button>
    );
  };

  if (accounts.length === 0) {
    return <Alert tone="warn" title="Belum ada akun">Tambahkan akun (kas, rekening bank, atau kartu kredit) di menu Pengaturan sebelum mencatat transaksi.</Alert>;
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="client_request_id" value={requestId} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="confirm_duplicate" value={confirmDup ? "1" : "0"} />

      <fieldset>
        <legend className="sr-only">Jenis transaksi</legend>
        <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-ink/[0.08] p-0.5">
          {(["expense", "income", "transfer"] as TxnType[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => { setType(t); setCategoryId(""); setConfirmDup(false); }}
              className={clsx("min-h-9 rounded-[8px] text-[13px] font-semibold", type === t ? (t === "expense" ? "bg-white text-neg shadow-[0_2px_6px_rgba(15,27,51,.15)]" : t === "income" ? "bg-white text-pos shadow-[0_2px_6px_rgba(15,27,51,.15)]" : "bg-white text-brand shadow-[0_2px_6px_rgba(15,27,51,.15)]") : "text-ink-2")}
            >
              {TXN_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <Label htmlFor="amount">Nominal</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-5 top-1/2 z-10 -translate-y-1/2 font-display text-base font-bold text-ink-2" aria-hidden>Rp</span>
          <Input
            id="amount"
            name="amount"
            inputMode="numeric"
            autoComplete="off"
            autoFocus={autoFocus}
            required
            value={amountText}
            onChange={(e) => { const n = parseRupiahInput(e.target.value); setAmountText(n ? formatNumber(n) : ""); setConfirmDup(false); }}
            placeholder="0"
            className="num !pl-12 font-display !text-xl font-bold"
            aria-describedby="amount-hint"
          />
        </div>
        <p id="amount-hint" className="sr-only">{amount ? rupiah(amount) : "Belum diisi"}</p>
      </div>

      {type !== "transfer" ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Kategori</legend>
          <input type="hidden" name="category_id" value={categoryId} />
          {!showAllCats ? (
            <>
              <div className="grid grid-cols-4 gap-1">{quickCats.map((c) => chip(c, true))}</div>
              <button type="button" onClick={() => setShowAllCats(true)} className="mt-2 min-h-10 text-sm font-semibold text-brand hover:underline">Semua kategori ({cats.length})</button>
            </>
          ) : (
            <>
              <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
                {groups.map(([group, list]) => (
                  <div key={group}>
                    <p className="mb-1.5 text-[13px] font-medium text-ink-2">{group}</p>
                    <div className="flex flex-wrap gap-1.5">{list.map((c) => chip(c))}</div>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setShowAllCats(false)} className="mt-2 min-h-10 text-sm font-semibold text-brand hover:underline">Tampilkan yang sering dipakai</button>
            </>
          )}
        </fieldset>
      ) : null}

      <div className={clsx("grid gap-3", type === "transfer" ? "sm:grid-cols-2" : "sm:grid-cols-2")}>
        <div>
          <Label htmlFor="account_id">{type === "transfer" ? "Dari akun" : type === "income" ? "Masuk ke akun" : "Dibayar dari akun"}</Label>
          <Select id="account_id" name="account_id" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
            <option value="" disabled>Pilih akun</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>
            ))}
          </Select>
        </div>
        {type === "transfer" ? (
          <div>
            <Label htmlFor="to_account_id">Ke akun</Label>
            <Select id="to_account_id" name="to_account_id" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} required>
              <option value="" disabled>Pilih akun tujuan</option>
              {activeAccounts.filter((a) => a.id !== accountId).map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>
              ))}
            </Select>
          </div>
        ) : (
          <div>
            <Label htmlFor="occurred_on">Tanggal</Label>
            <Input id="occurred_on" name="occurred_on" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        )}
      </div>
      {type === "transfer" && (
        <div>
          <Label htmlFor="occurred_on">Tanggal</Label>
          <Input id="occurred_on" name="occurred_on" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <p className="mt-1 text-xs text-ink-2">Transfer hanya memindahkan saldo, tidak dihitung sebagai pemasukan atau pengeluaran. Bayar tagihan kartu kredit = transfer dari rekening ke kartu.</p>
        </div>
      )}

      <div>
        <Label htmlFor="description" hint="(opsional)">Catatan</Label>
        <Input id="description" name="description" maxLength={280} defaultValue={initial?.description ?? ""} placeholder={type === "income" ? "mis. Gaji Desember" : "mis. Belanja mingguan"} />
      </div>

      <div className="rounded-xl border border-line">
        <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} className="flex min-h-11 w-full items-center justify-between px-3 text-sm font-semibold text-ink-2">
          Detail lainnya (metode bayar, pembayar)
          <ChevronDown size={18} className={clsx("transition-transform", moreOpen && "rotate-180")} aria-hidden />
        </button>
        <div className={clsx("grid gap-3 px-3 pb-3 sm:grid-cols-2", !moreOpen && "hidden")}>
          <div>
            <Label htmlFor="payment_method">Metode pembayaran</Label>
            <Select id="payment_method" name="payment_method" defaultValue={initial?.payment_method ?? ""}>
              <option value="">—</option>
              {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="paid_by">{type === "income" ? "Diterima oleh" : "Dilakukan oleh"}</Label>
            <Select id="paid_by" name="paid_by" defaultValue={initial?.paid_by ?? currentUserId}>
              {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
            </Select>
          </div>
        </div>
      </div>

      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      {state?.duplicates && !confirmDup && (
        <Alert tone="warn" title="Mungkin transaksi ganda">
          <p>Sudah ada transaksi dengan nominal, tanggal, dan akun yang sama:</p>
          <ul className="mt-1 list-disc pl-5">{state.duplicates.map((d) => <li key={d.id}>{d.label}</li>)}</ul>
          <p className="mt-1">Jika memang transaksi berbeda, tekan &ldquo;Tetap simpan&rdquo;.</p>
        </Alert>
      )}
      {state?.ok && !editing && <Alert tone="pos">Tersimpan. Saldo dan dasbor sudah diperbarui.</Alert>}

      <div className="flex gap-2">
        {state?.duplicates && !confirmDup ? (
          <Button type="submit" className="flex-1" disabled={pending} onClick={() => setConfirmDup(true)}>Tetap simpan</Button>
        ) : (
          <Button type="submit" className="flex-1" disabled={pending || !amount}>{pending ? "Menyimpan…" : editing ? "Simpan perubahan" : "Simpan"}</Button>
        )}
      </div>
    </form>
  );
}
