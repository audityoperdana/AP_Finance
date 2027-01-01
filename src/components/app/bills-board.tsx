"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, CreditCard, Home, Landmark, Pencil, Plus, Repeat, RotateCcw, Smartphone, Trash2, Tv, type LucideIcon } from "lucide-react";
import { ConfirmSheet, IconTile, ListGroup, ListSection, Sheet, SwipeRow, inlineInputCls, type SwipeAction } from "@/components/ios";
import { Alert, Button, Card, Progress } from "@/components/ui";
import { deleteBill, payBill, saveBill, unpayBill, type ActionResult } from "@/app/(app)/actions";
import { BILL_KIND_LABEL, statusLabel, type BillKind, type BillView } from "@/lib/bills";
import { formatDate, formatNumber, monthLabel, parseRupiahInput, rupiah, todayJakarta } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Account, type Category } from "@/lib/types";

const KIND_STYLE: Record<BillKind, { icon: LucideIcon; fg: string; bg: string }> = {
  household: { icon: Home, fg: "#ffffff", bg: "#2f54eb" },
  subscription: { icon: Tv, fg: "#ffffff", bg: "#7c3aed" },
  other: { icon: Repeat, fg: "#ffffff", bg: "#5b6478" },
  credit_card: { icon: CreditCard, fg: "#ffffff", bg: "#c2570c" },
  paylater: { icon: Smartphone, fg: "#ffffff", bg: "#d6246e" },
  instalment: { icon: Landmark, fg: "#ffffff", bg: "#0880a8" },
};

const STATUS_TONE: Record<BillView["status"], string> = {
  paid: "text-pos",
  overdue: "text-neg font-semibold",
  due_soon: "text-warn font-semibold",
  upcoming: "text-ink-2",
  not_started: "text-ink-2",
  finished: "text-pos",
};

export interface BillsBoardProps {
  sections: { kind: BillKind; hint: string }[];
  bills: BillView[];
  accounts: Account[];
  categories: Category[];
  isAdmin: boolean;
  monthKey: string;
}

export function BillsBoard({ sections, bills, accounts, categories, isAdmin, monthKey }: BillsBoardProps) {
  const [editing, setEditing] = useState<BillView | { kind: BillKind } | null>(null);
  const [paying, setPaying] = useState<BillView | null>(null);
  const [confirm, setConfirm] = useState<{ bill: BillView; mode: "delete" | "unpay" } | null>(null);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [pending, startTransition] = useTransition();

  const active = bills.filter((b) => b.status !== "not_started" && b.status !== "finished");
  const due = active.reduce((s, b) => s + (b.paidThisPeriod ? Number(b.paidThisPeriod.amount) : b.amount), 0);
  const paid = active.reduce((s, b) => s + (b.paidThisPeriod ? Number(b.paidThisPeriod.amount) : 0), 0);
  const overdue = active.filter((b) => b.status === "overdue");
  const pct = due > 0 ? (paid / due) * 100 : 0;

  const run = (fn: (s: ActionResult, fd: FormData) => Promise<ActionResult>, fields: Record<string, string>, after?: () => void) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    startTransition(async () => { const res = await fn(undefined, fd); after?.(); setNotice(res); });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card tile className="!p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs text-ink-2">Sisa yang harus dibayar · {monthLabel(monthKey)}</p>
            <p className="num font-display text-[28px] font-bold leading-tight text-ink">{rupiah(due - paid)}</p>
          </div>
          {overdue.length > 0 && <span className="rounded-full bg-neg-soft px-2.5 py-1 text-xs font-semibold text-neg">{overdue.length} terlambat</span>}
        </div>
        <div className="my-3"><Progress value={pct} tone={pct >= 100 ? "pos" : "brand"} label="Tagihan yang sudah dibayar bulan ini" /></div>
        <p className="num text-xs text-ink-2">{rupiah(paid)} dari {rupiah(due)} sudah dibayar · {active.filter((b) => b.paidThisPeriod).length}/{active.length} tagihan lunas</p>
      </Card>

      {notice?.error && <Alert tone="neg">{notice.error}</Alert>}
      {notice?.ok && <Alert tone="pos">{notice.message}</Alert>}

      {sections.map(({ kind, hint }) => {
        const list = bills.filter((b) => b.kind === kind).sort((a, b) => order(a) - order(b) || a.daysLeft - b.daysLeft);
        const st = KIND_STYLE[kind];
        const sectionDue = list.filter((b) => b.status !== "not_started" && b.status !== "finished").reduce((s, b) => s + b.amount, 0);
        return (
          <ListSection key={kind} onNavy title={`${BILL_KIND_LABEL[kind]}${sectionDue ? ` · ${rupiah(sectionDue)}/bln` : ""}`} footer={hint}>
            <ListGroup>
              {list.map((b) => {
                const actions: SwipeAction[] = [];
                if (b.paidThisPeriod) actions.push({ label: "Batal lunas", icon: RotateCcw, tone: "archive", onAction: () => setConfirm({ bill: b, mode: "unpay" }) });
                if (isAdmin) {
                  actions.push({ label: "Ubah", icon: Pencil, tone: "edit", onAction: () => setEditing(b) });
                  actions.push({ label: "Hapus", icon: Trash2, tone: "delete", onAction: () => setConfirm({ bill: b, mode: "delete" }) });
                }
                const canPay = b.status === "overdue" || b.status === "due_soon" || b.status === "upcoming";
                const inner = (
                  <>
                    <IconTile icon={st.icon} fg={st.fg} bg={st.bg} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-ink">{b.name}</span>
                      <span className={clsx("block truncate text-xs", STATUS_TONE[b.status])}>
                        {statusLabel(b)}
                        {b.total_instalments ? <span className="text-ink-2"> · {b.paidCount}/{b.total_instalments}x</span> : null}
                      </span>
                      {b.total_instalments ? (
                        <span className="mt-1.5 block max-w-40"><Progress value={(b.paidCount / b.total_instalments) * 100} tone="brand" ticks={24} label={`Cicilan ${b.name} terbayar`} /></span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="num text-[15px] font-semibold text-ink">{rupiah(b.paidThisPeriod ? Number(b.paidThisPeriod.amount) : b.amount)}</span>
                      {canPay ? (
                        <span className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">Bayar</span>
                      ) : b.status === "paid" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-pos"><Check size={14} strokeWidth={3} aria-hidden />Lunas</span>
                      ) : b.remainingAmount ? (
                        <span className="num text-[11px] text-ink-2">sisa {rupiah(b.remainingAmount)}</span>
                      ) : null}
                    </span>
                  </>
                );
                const content = canPay ? (
                  <button type="button" onClick={() => setPaying(b)} className="flex w-full items-center gap-3.5 py-2.5 pl-4 pr-3 text-left" aria-label={`Bayar ${b.name}, ${rupiah(b.amount)}, ${statusLabel(b)}`}>{inner}</button>
                ) : (
                  <div className="flex items-center gap-3.5 py-2.5 pl-4 pr-3">{inner}</div>
                );
                return actions.length ? <SwipeRow key={b.id} label={b.name} actions={actions}>{content}</SwipeRow> : <li key={b.id}>{content}</li>;
              })}
              {isAdmin && (
                <li>
                  <button type="button" onClick={() => setEditing({ kind })} className="flex min-h-[52px] w-full items-center gap-3.5 pl-4 text-[15px] font-semibold text-brand">
                    <span className="grid size-[30px] place-items-center rounded-full bg-brand text-white" aria-hidden><Plus size={18} /></span>
                    Tambah {BILL_KIND_LABEL[kind].toLowerCase()}
                  </button>
                </li>
              )}
              {!isAdmin && list.length === 0 && <li className="px-4 py-4 text-sm text-ink-2">Belum ada. Administrator dapat menambahkannya.</li>}
            </ListGroup>
          </ListSection>
        );
      })}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing && "id" in editing ? "Ubah tagihan" : `Tambah ${editing ? BILL_KIND_LABEL[editing.kind].toLowerCase() : ""}`}>
        {editing && <BillEditor key={"id" in editing ? editing.id : editing.kind} bill={"id" in editing ? editing : null} kind={editing.kind} accounts={accounts} categories={categories} onDone={(r) => { setEditing(null); setNotice(r); }} />}
      </Sheet>

      <Sheet open={paying !== null} onClose={() => setPaying(null)} title={paying ? `Bayar ${paying.name}` : "Bayar"}>
        {paying && <PayForm key={paying.id} bill={paying} note={statusLabel(paying)} accounts={accounts} onDone={(r) => { setPaying(null); setNotice(r); }} />}
      </Sheet>

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        pending={pending}
        tone={confirm?.mode === "unpay" ? "archive" : "delete"}
        title={confirm?.mode === "unpay" ? `Batalkan tanda lunas “${confirm?.bill.name}”?` : `Hapus “${confirm?.bill.name}”?`}
        message={confirm?.mode === "unpay"
          ? "Transaksi pembayarannya ikut dibatalkan (tetap terlihat di riwayat audit)."
          : "Jadwal tagihan ini dihapus. Transaksi pembayaran yang sudah tercatat tetap tersimpan."}
        confirmLabel={confirm?.mode === "unpay" ? "Batalkan tanda lunas" : "Hapus tagihan"}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.mode === "unpay" && confirm.bill.paidThisPeriod) run(unpayBill, { payment_id: confirm.bill.paidThisPeriod.id }, () => setConfirm(null));
          else run(deleteBill, { id: confirm.bill.id }, () => setConfirm(null));
        }}
      />
    </div>
  );
}

function order(b: BillView) {
  return { overdue: 0, due_soon: 1, upcoming: 2, paid: 3, not_started: 4, finished: 5 }[b.status];
}

const rowCls = "flex min-h-[52px] items-center gap-3 px-4";
const labelCls = "w-28 shrink-0 text-[15px]";

function BillEditor({ bill, kind, accounts, categories, onDone }: { bill: BillView | null; kind: BillKind; accounts: Account[]; categories: Category[]; onDone: (r: ActionResult) => void }) {
  const [state, action, pending] = useActionState(saveBill, undefined);
  const [amount, setAmount] = useState(bill ? formatNumber(bill.amount) : "");
  const isDebt = kind === "credit_card" || kind === "paylater" || kind === "instalment";
  const liabilityAccounts = useMemo(() => accounts.filter((a) => a.is_liability && !a.archived_at), [accounts]);
  const payAccounts = useMemo(() => accounts.filter((a) => !a.is_liability && !a.archived_at), [accounts]);
  const expenseCats = useMemo(() => categories.filter((c) => c.kind === "expense" && !c.archived_at), [categories]);
  const [liability, setLiability] = useState(bill?.liability_account_id ?? "");
  const guessCat = expenseCats.find((c) => (kind === "paylater" || kind === "instalment" ? /cicilan|pinjaman|kartu/i : kind === "subscription" ? /hiburan|internet|langganan/i : /listrik|air|internet/i).test(c.name))?.id ?? "";
  useEffect(() => { if (state?.ok) onDone(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per result

  return (
    <form action={action} className="space-y-4 pt-2">
      {bill && <input type="hidden" name="id" value={bill.id} />}
      <input type="hidden" name="kind" value={kind} />
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className={rowCls}><label htmlFor="bl-name" className={labelCls}>Nama</label><input id="bl-name" name="name" required maxLength={80} defaultValue={bill?.name} placeholder={kind === "household" ? "mis. Listrik PLN" : kind === "paylater" ? "mis. Shopee PayLater" : kind === "credit_card" ? "mis. Kartu BCA" : kind === "instalment" ? "mis. Cicilan motor" : "mis. Netflix"} className={inlineInputCls} autoFocus /></li>
        <li className={rowCls}><label htmlFor="bl-amount" className={labelCls}>{isDebt ? "Cicilan/bln" : "Perkiraan/bln"}</label><span className="text-ink-2" aria-hidden>Rp</span><input id="bl-amount" name="amount" inputMode="numeric" required value={amount} onChange={(e) => { const n = parseRupiahInput(e.target.value); setAmount(n ? formatNumber(n) : ""); }} placeholder="0" className={`num ${inlineInputCls}`} /></li>
        <li className={rowCls}><label htmlFor="bl-due" className={labelCls}>Jatuh tempo tgl</label><input id="bl-due" name="due_day" type="number" inputMode="numeric" min={1} max={31} required defaultValue={bill?.due_day ?? 10} className={inlineInputCls} /></li>
        <li className={rowCls}><label htmlFor="bl-start" className={labelCls}>Mulai bulan</label><input id="bl-start" name="start_month" type="month" required defaultValue={(bill?.start_month ?? todayJakarta()).slice(0, 7)} className={inlineInputCls} /></li>
        {(kind === "instalment" || kind === "paylater") && (
          <li className={rowCls}><label htmlFor="bl-tenor" className={labelCls}>Tenor (kali)</label><input id="bl-tenor" name="total_instalments" type="number" inputMode="numeric" min={1} max={600} defaultValue={bill?.total_instalments ?? ""} placeholder="kosong = tanpa akhir" className={inlineInputCls} /></li>
        )}
        {isDebt && (
          <li className={rowCls}><label htmlFor="bl-liab" className={labelCls}>Akun utang</label>
            <select id="bl-liab" name="liability_account_id" value={liability} onChange={(e) => setLiability(e.target.value)} className={inlineInputCls}>
              <option value="">Tidak dihubungkan</option>
              {liabilityAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>)}
            </select></li>
        )}
        {!liability && (
          <li className={rowCls}><label htmlFor="bl-cat" className={labelCls}>Kategori</label>
            <select id="bl-cat" name="category_id" required defaultValue={bill?.category_id ?? guessCat} className={inlineInputCls}>
              <option value="" disabled>Pilih…</option>
              {expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></li>
        )}
        <li className={rowCls}><label htmlFor="bl-from" className={labelCls}>Bayar dari</label>
          <select id="bl-from" name="pay_from_account_id" defaultValue={bill?.pay_from_account_id ?? ""} className={inlineInputCls}>
            <option value="">Pilih saat bayar</option>
            {payAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select></li>
        <li className={rowCls}><label htmlFor="bl-notes" className={labelCls}>Catatan</label><input id="bl-notes" name="notes" maxLength={280} defaultValue={bill?.notes ?? ""} placeholder="no. pelanggan, dll." className={inlineInputCls} /></li>
      </ul>
      <p className="px-4 text-xs text-ink-2">
        {liability ? "Dibayar sebagai transfer ke akun utang: utang berkurang, tidak dihitung sebagai pengeluaran dua kali." : isDebt ? "Tanpa akun utang, pembayaran dicatat sebagai pengeluaran pada kategori di atas." : "Saat ditandai lunas, pengeluarannya langsung tercatat."}
      </p>
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : bill ? "Simpan perubahan" : "Tambah"}</Button>
    </form>
  );
}

export function PayForm({ bill, note, accounts, onDone }: { bill: Pick<BillView, "id" | "amount" | "period" | "dueDate" | "pay_from_account_id" | "liability_account_id">; note: string; accounts: Account[]; onDone: (r: ActionResult) => void }) {
  const [state, action, pending] = useActionState(payBill, undefined);
  const [amount, setAmount] = useState(formatNumber(bill.amount));
  const [requestId] = useState(() => crypto.randomUUID());
  const payAccounts = accounts.filter((a) => !a.archived_at && a.id !== bill.liability_account_id);
  useEffect(() => { if (state?.ok) onDone(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per result
  return (
    <form action={action} className="space-y-4 pt-2">
      <input type="hidden" name="bill_id" value={bill.id} />
      <input type="hidden" name="period" value={bill.period} />
      <input type="hidden" name="client_request_id" value={requestId} />
      <p className="px-1 text-sm text-ink-2">Jatuh tempo {formatDate(bill.dueDate)} · {note}</p>
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className={rowCls}><label htmlFor="p-amount" className={labelCls}>Jumlah</label><span className="text-ink-2" aria-hidden>Rp</span><input id="p-amount" name="amount" inputMode="numeric" required value={amount} onChange={(e) => { const n = parseRupiahInput(e.target.value); setAmount(n ? formatNumber(n) : ""); }} className={`num ${inlineInputCls}`} /></li>
        <li className={rowCls}><label htmlFor="p-acc" className={labelCls}>Dari akun</label>
          <select id="p-acc" name="account_id" required defaultValue={bill.pay_from_account_id ?? payAccounts[0]?.id} className={inlineInputCls}>
            {payAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>)}
          </select></li>
        <li className={rowCls}><label htmlFor="p-date" className={labelCls}>Tanggal bayar</label><input id="p-date" name="paid_on" type="date" required defaultValue={todayJakarta()} max={todayJakarta()} className={inlineInputCls} /></li>
      </ul>
      <p className="px-4 text-xs text-ink-2">{bill.liability_account_id ? "Dicatat sebagai transfer ke akun utang (utang berkurang)." : "Dicatat sebagai pengeluaran."}</p>
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Tandai lunas"}</Button>
    </form>
  );
}
