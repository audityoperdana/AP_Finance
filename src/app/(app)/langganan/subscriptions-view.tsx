"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { ChevronDown, Layers, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PayRowBody, usePay } from "@/components/app/pay-list";
import { ConfirmSheet, IconTile, ListGroup, RowContent, Sheet, SwipeConfirm, SwipeRow, type SwipeAction } from "@/components/ios";
import { Alert, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { deleteBill, setSubscriptionPaused, type ActionResult } from "@/app/(app)/actions";
import type { Bill, BillPayment } from "@/lib/bills";
import type { Brand } from "@/lib/brands";
import { dayMonth, formatDate, monthLabel, rupiah } from "@/lib/format";
import { countdown, cycleLabel, cycleOf, indexPayments, monthlyCost, occurrencesIn, openOccurrences, payRows, yearlyCost, type Occurrence, type PayRowData } from "@/lib/subscriptions";
import type { Account, Category } from "@/lib/types";
import { Calendar } from "./calendar";
import { ReviewFlow } from "./review-flow";
import { ReminderToggle } from "./reminder-toggle";
import { SpendCard } from "./spend-card";
import { SubscriptionForm } from "./subscription-form";

type Action = (s: ActionResult, fd: FormData) => Promise<ActionResult>;
type Dialog = { type: "form"; bill: Bill | null } | { type: "detail"; bill: Bill } | { type: "delete"; bill: Bill } | null;

export function SubscriptionsView({ bills, payments, accounts, categories, brands, today, initialDate, isAdmin, startReview = false }: { bills: Bill[]; payments: BillPayment[]; accounts: Account[]; categories: Category[]; brands: Brand[]; today: string; initialDate: string; isAdmin: boolean; startReview?: boolean }) {
  const [month, setMonth] = useState(initialDate.slice(0, 7));
  const [date, setDate] = useState(initialDate);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reviewing, setReviewing] = useState(startReview && isAdmin);
  const fromLink = initialDate !== today; // dibuka dari pengingat: kalendernya langsung terbuka
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [pending, startTransition] = useTransition();

  const per = (b: Bill) => (b.cycle_unit || b.frequency === "yearly" ? `per ${cycleLabel(cycleOf(b))}` : "per bulan");
  const brandOf = (b: Bill) => brands.find((x) => x.slug === b.brand);
  const sourceOf = (b: Bill) => accounts.find((a) => a.id === b.pay_from_account_id);
  const paid = useMemo(() => indexPayments(payments), [payments]);
  const inMonth = useMemo(() => occurrencesIn(bills, paid, month, today), [bills, paid, month, today]);
  const active = useMemo(() => bills.filter((b) => !b.paused_at), [bills]);
  const open = useMemo(() => active.flatMap((b) => openOccurrences(b, paid, today)).sort((a, b) => a.date.localeCompare(b.date)), [active, paid, today]);
  const next = open.find((o) => o.status !== "overdue");
  const paused = bills.filter((b) => b.paused_at);
  const pay = usePay(accounts, setNotice);
  const rowOf = (o: Occurrence): PayRowData => ({ key: `${o.bill.id}:${o.period}`, billId: o.bill.id, period: o.period, date: o.date, name: o.bill.name, brand: o.bill.brand, amount: o.amount, sub: o.payment ? `Dibayar ${dayMonth(o.payment.paid_on, today)}` : countdown(o.daysLeft), late: o.daysLeft <= 0, paymentId: o.payment?.id ?? null, accountId: o.bill.pay_from_account_id, liabilityId: null });
  const rows = payRows(active, paid, today, (b) => [per(b), sourceOf(b)?.name].filter(Boolean).join(", "));
  const onDay = inMonth.filter((o) => o.date === date);
  const monthTotal = inMonth.reduce((s, o) => s + o.amount, 0);
  const monthPaid = inMonth.reduce((s, o) => s + (o.payment ? o.amount : 0), 0);

  const close = () => setDialog(null);
  const done = (r: ActionResult) => { close(); setNotice(r); };
  const run = (fn: Action, fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    startTransition(async () => done(await fn(undefined, fd)));
  };
  const togglePause = (b: Bill) => run(setSubscriptionPaused, { id: b.id, pause: b.paused_at ? "0" : "1" });

  const logo = (b: Bill, size = 38) => <BrandLogo brand={brandOf(b)} name={b.name} size={size} />;
  const editActions = (b: Bill): SwipeAction[] => isAdmin ? [
    { label: "Ubah", icon: Pencil, tone: "edit", onAction: () => setDialog({ type: "form", bill: b }) },
    { label: b.paused_at ? "Lanjut" : "Jeda", icon: b.paused_at ? Play : Pause, tone: "archive", onAction: () => togglePause(b) },
    { label: "Hapus", icon: Trash2, tone: "delete", onAction: () => setDialog({ type: "delete", bill: b }) },
  ] : [];
  const payRow = (r: PayRowData, actions?: SwipeAction[]) => {
    const bill = bills.find((b) => b.id === r.billId)!;
    return (
      <SwipeRow key={r.key} label={r.name} commit={pay.commit(r)} actions={actions}>
        <button type="button" onClick={() => setDialog({ type: "detail", bill })} className="block w-full"><PayRowBody row={r} busy={pay.busy === r.key} icon={logo(bill)} /></button>
      </SwipeRow>
    );
  };

  if (!bills.length) {
    return (
      <>
        <PageHeader title="Langganan" />
        <EmptyState title="Belum ada langganan" body={isAdmin ? "Tambahkan Netflix, iCloud, ChatGPT, dan lainnya. Tanggal tagihannya langsung muncul di kalender." : "Administrator dapat menambahkannya."} action={isAdmin && <Button onClick={() => setDialog({ type: "form", bill: null })}><Plus size={18} aria-hidden /> Tambah langganan</Button>} />
        {formSheet()}
      </>
    );
  }

  function formSheet() {
    const f = dialog?.type === "form" ? dialog : null;
    // Saat mengubah: tanggal terbuka paling awal, termasuk yang terlambat, agar menyimpan tanpa mengubah tanggal tidak menggeser jadwal.
    const initial = f?.bill ? openOccurrences({ ...f.bill, paused_at: null }, paid, today)[0]?.date ?? today : date >= today ? date : today;
    return (
      <Sheet open={!!f} onClose={close} title={f?.bill ? "Ubah langganan" : "Tambah langganan"}>
        {f && <SubscriptionForm key={f.bill?.id ?? "new"} bill={f.bill} nextDate={initial} brands={brands} accounts={accounts} categories={categories} onDone={done} />}
      </Sheet>
    );
  }

  const detail = dialog?.type === "detail" ? dialog.bill : null;
  const detailOpen = detail ? openOccurrences(detail, paid, today)[0] : undefined;

  return (
    <>
      <PageHeader title="Langganan" action={isAdmin && <Button variant="secondary" onClick={() => setDialog({ type: "form", bill: null })}><Plus size={18} aria-hidden /> Tambah</Button>} />
      {notice && <div className="mb-4"><Alert tone={notice.error ? "neg" : "pos"}>{notice.error ?? notice.message}</Alert></div>}

      <div className="grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-5">
          <Card tile className="!p-5">
            <p className="text-sm">Rata-rata per bulan</p>
            <p className="num font-display mt-0.5 whitespace-nowrap text-[clamp(1.8rem,9vw,2.4rem)] font-semibold leading-tight">{rupiah(active.reduce((s, b) => s + monthlyCost(b), 0))}</p>
            <p className="mt-1 text-sm">{active.length} langganan aktif{next && <>, berikutnya {next.bill.name} {countdown(next.daysLeft).toLowerCase()}</>}</p>
          </Card>

          <section aria-labelledby="next-title">
            <h2 id="next-title" className="mb-2 px-1 text-[15px] font-semibold">Tagihan berikutnya</h2>
            <ListGroup>
              {rows.map((r) => payRow(r, editActions(bills.find((b) => b.id === r.billId)!)))}
              {!rows.length && <li className="px-4 py-4 text-sm text-ink-2">Semua langganan sedang dijeda.</li>}
              {isAdmin && active.length > 0 && <li><button type="button" onClick={() => setReviewing(true)} className="block w-full"><RowContent icon={<IconTile icon={Layers} fg="#ffffff" bg="#c91f7c" className="!size-[38px] !rounded-[9px]" />} title="Tinjau langganan" subtitle="Lihat satu per satu, lalu jeda yang tidak perlu" chevron /></button></li>}
            </ListGroup>
            <p className="mt-1.5 px-1 text-xs text-on-canvas-2">Geser ke kanan kalau sudah dibayar. Geser lagi untuk membatalkan.</p>
          </section>
        </div>

        <div className="space-y-3">
          <Fold title="Kalender" hint={`${rupiah(monthPaid)} dari ${rupiah(monthTotal)} dibayar di ${monthLabel(month)}`} open={fromLink}>
            <Calendar month={month} selected={date} today={today} occurrences={inMonth} brands={brands} onMonth={setMonth} onSelect={setDate} />
            {date.startsWith(month) && (
              <div aria-live="polite" className="-mx-4 -mb-4 mt-3 border-t border-ink/10">
                <p className="px-4 pb-1 pt-3 text-[13px] text-ink-2">{date === today ? "Hari ini" : formatDate(date)}</p>
                <ul>
                  {onDay.map((o) => payRow(rowOf(o)))}
                  {!onDay.length && <li className="px-4 pb-4 text-sm text-ink-2">Tidak ada tagihan di tanggal ini.</li>}
                  {!onDay.length && isAdmin && date >= today && <li><button type="button" onClick={() => setDialog({ type: "form", bill: null })} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-[15px] font-semibold text-brand"><Plus size={18} aria-hidden /> Tambah langganan di tanggal ini</button></li>}
                </ul>
              </div>
            )}
          </Fold>
          <Fold title="Biaya" hint={`${rupiah(active.reduce((s, b) => s + yearlyCost(b), 0))} setahun`}><SpendCard bills={bills} paid={paid} brands={brands} today={today} /></Fold>
          {paused.length > 0 && (
            <Fold title="Dijeda" hint={`${paused.length} langganan`}>
              <ul className="-mx-4 -mb-4">
                {paused.map((b) => {
                  const body = <button type="button" onClick={() => setDialog({ type: "detail", bill: b })} className="block w-full"><RowContent icon={logo(b)} title={b.name} subtitle={`${rupiah(b.amount)} ${per(b)}`} chevron /></button>;
                  return isAdmin ? <SwipeRow key={b.id} label={b.name} actions={editActions(b)}>{body}</SwipeRow> : <li key={b.id}>{body}</li>;
                })}
              </ul>
            </Fold>
          )}
          <ReminderToggle />
        </div>
      </div>

      {formSheet()}
      {reviewing && active.length + paused.length > 0 && <ReviewFlow bills={active} paid={paid} brands={brands} today={today} onClose={(message) => { setReviewing(false); if (message) setNotice({ ok: true, message }); }} />}

      <Sheet open={!!detail} onClose={close} title={detail?.name ?? ""}>
        {detail && (
          <div className="space-y-4 pt-1">
            <div className="flex items-center gap-4 px-1">
              <BrandLogo brand={brandOf(detail)} name={detail.name} size={64} />
              <p><span className="num block font-display text-2xl font-bold">{rupiah(detail.amount)}</span><span className="text-sm text-ink-2">{per(detail)}{per(detail) !== "per bulan" && <>, rata-rata <span className="num">{rupiah(monthlyCost(detail))}</span> per bulan</>}</span></p>
            </div>
            <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
              <li><RowContent title="Status" value={detail.paused_at ? "Dijeda" : detailOpen?.status === "overdue" ? "Terlambat" : "Aktif"} /></li>
              {detailOpen && <li><RowContent title="Tagihan berikutnya" value={formatDate(detailOpen.date)} subtitle={countdown(detailOpen.daysLeft)} /></li>}
              <li>{sourceOf(detail)
                ? <Link href={`/kartu?akun=${detail.pay_from_account_id}`} className="block"><RowContent title="Dibayar dari" value={sourceOf(detail)!.name} chevron /></Link>
                : <RowContent title="Dibayar dari" value="Belum ditentukan" />}</li>
              <li><RowContent title="Kategori" value={categories.find((c) => c.id === detail.category_id)?.name ?? "Belum dipilih"} /></li>
              {detail.notes && <li className="px-4 py-3 text-sm text-ink-2">{detail.notes}</li>}
            </ul>
            {detailOpen && <SwipeConfirm label="Geser kalau sudah dibayar" doneLabel="Dibayar" pending={pay.busy !== null} onConfirm={() => { close(); pay.commit(rowOf(detailOpen)).onCommit(); }} />}
            {detailOpen && <button type="button" onClick={() => { close(); pay.openForm(rowOf(detailOpen)); }} className="min-h-11 w-full text-sm font-semibold text-brand">Jumlah, akun, atau tanggalnya beda</button>}
            {isAdmin && (
              <div className="grid grid-cols-3 gap-2">
                <Button variant="ghost" className="!px-2" onClick={() => setDialog({ type: "form", bill: detail })}><Pencil size={16} aria-hidden /> Ubah</Button>
                <Button variant="ghost" className="!px-2" disabled={pending} onClick={() => togglePause(detail)}>{detail.paused_at ? <><Play size={16} aria-hidden /> Lanjutkan</> : <><Pause size={16} aria-hidden /> Jeda</>}</Button>
                <Button variant="ghost" className="!px-2 !text-neg" onClick={() => setDialog({ type: "delete", bill: detail })}><Trash2 size={16} aria-hidden /> Hapus</Button>
              </div>
            )}
          </div>
        )}
      </Sheet>

      {pay.sheet}

      <ConfirmSheet
        open={dialog?.type === "delete"} onClose={close} pending={pending}
        title={dialog?.type === "delete" ? `Hapus “${dialog.bill.name}”?` : ""}
        message="Jadwal dan riwayatnya hilang dari kalender dan grafik langganan. Transaksi yang sudah tercatat tetap ada. Pilih Jeda bila hanya berhenti sementara."
        confirmLabel="Hapus langganan" onConfirm={() => dialog?.type === "delete" && run(deleteBill, { id: dialog.bill.id })}
      />
    </>
  );
}

/** Bagian yang tertutup sampai diketuk. */
function Fold({ title, hint, open = false, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="glass group overflow-hidden rounded-[16px]">
      <summary className="flex min-h-[60px] cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-ink">{title}</span>{hint && <span className="num block truncate text-xs text-ink-2">{hint}</span>}</span>
        <ChevronDown size={19} className="shrink-0 text-ink-2 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
