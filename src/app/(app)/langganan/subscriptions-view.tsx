"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import clsx from "clsx";
import { ArrowUpRight, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PayForm } from "@/components/app/bills-board";
import { ConfirmSheet, ListGroup, ListSection, RowContent, Segmented, Sheet, SwipeRow } from "@/components/ios";
import { Alert, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { deleteBill, setSubscriptionPaused, unpayBill, type ActionResult } from "@/app/(app)/actions";
import type { Bill, BillPayment } from "@/lib/bills";
import { brandTint, type Brand } from "@/lib/brands";
import { formatDate, monthLabel, rupiah } from "@/lib/format";
import { countdown, indexPayments, monthlyCost, nextOccurrence, occurrencesIn, openOccurrences, yearlyCost, type Occurrence } from "@/lib/subscriptions";
import type { Account, Category } from "@/lib/types";
import { Calendar, STATUS, StatusDot } from "./calendar";
import { ReviewFlow } from "./review-flow";
import { ReminderToggle } from "./reminder-toggle";
import { SpendCard } from "./spend-card";
import { SubscriptionForm } from "./subscription-form";

type Action = (s: ActionResult, fd: FormData) => Promise<ActionResult>;
type Dialog = { type: "form"; bill: Bill | null } | { type: "pay"; o: Occurrence } | { type: "detail"; bill: Bill } | { type: "delete"; bill: Bill } | { type: "unpay"; o: Occurrence } | null;

export function SubscriptionsView({ bills, payments, accounts, categories, brands, today, initialDate, isAdmin, startReview = false }: { bills: Bill[]; payments: BillPayment[]; accounts: Account[]; categories: Category[]; brands: Brand[]; today: string; initialDate: string; isAdmin: boolean; startReview?: boolean }) {
  const [month, setMonth] = useState(initialDate.slice(0, 7));
  const [date, setDate] = useState(initialDate);
  const [tab, setTab] = useState<"active" | "paused">("active");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [allOverdue, setAllOverdue] = useState(false);
  const [reviewing, setReviewing] = useState(startReview && isAdmin);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [pending, startTransition] = useTransition();

  const paid = useMemo(() => indexPayments(payments), [payments]);
  const inMonth = useMemo(() => occurrencesIn(bills, paid, month, today), [bills, paid, month, today]);
  const active = useMemo(() => bills.filter((b) => !b.paused_at), [bills]);
  const open = useMemo(() => active.flatMap((b) => openOccurrences(b, paid, today)).sort((a, b) => a.date.localeCompare(b.date)), [active, paid, today]);
  const overdue = open.filter((o) => o.status === "overdue");
  const next = open.find((o) => o.status !== "overdue");
  const paused = bills.filter((b) => b.paused_at);
  const listed = tab === "active" ? [...active].sort((a, b) => nextDate(a).localeCompare(nextDate(b))) : paused;
  const onDay = inMonth.filter((o) => o.date === date);
  const monthTotal = inMonth.reduce((s, o) => s + o.amount, 0);
  const monthPaid = inMonth.reduce((s, o) => s + (o.payment ? o.amount : 0), 0);

  function nextDate(b: Bill): string { return nextOccurrence(b, paid, today)?.date ?? "9999"; }
  const brandOf = (b: Bill) => brands.find((x) => x.slug === b.brand);
  const sourceOf = (b: Bill) => accounts.find((a) => a.id === b.pay_from_account_id);
  const close = () => setDialog(null);
  const done = (r: ActionResult) => { close(); setNotice(r); };
  const run = (fn: Action, fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    startTransition(async () => done(await fn(undefined, fd)));
  };
  const togglePause = (b: Bill) => run(setSubscriptionPaused, { id: b.id, pause: b.paused_at ? "0" : "1" });
  const selectDay = (d: string) => { setDate(d); setMonth(d.slice(0, 7)); };

  const occurrenceRow = (o: Occurrence) => (
    <li key={`${o.bill.id}:${o.period}`} className="flex min-h-[64px] items-center gap-3 px-4 py-2">
      <button type="button" onClick={() => setDialog({ type: "detail", bill: o.bill })} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Rincian ${o.bill.name}`}>
        <BrandLogo brand={brandOf(o.bill)} name={o.bill.name} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium text-ink">{o.bill.name}</span>
          <span className={clsx("flex items-center gap-1.5 text-xs", STATUS[o.status].text)}><StatusDot status={o.status} size={15} />{o.status === "paid" ? `Lunas ${formatDate(o.payment!.paid_on)}` : countdown(o.daysLeft)}</span>
          <span className="block truncate text-xs text-ink-2">{sourceOf(o.bill)?.name ?? "Sumber bayar belum ditentukan"}</span>
        </span>
      </button>
      <span className="flex shrink-0 flex-col items-end">
        <span className="num text-[15px] font-semibold text-ink">{rupiah(o.amount)}</span>
        {o.payment
          ? <button type="button" onClick={() => setDialog({ type: "unpay", o })} className="min-h-9 text-xs font-semibold text-ink-2 underline underline-offset-2">Batalkan</button>
          : <button type="button" onClick={() => setDialog({ type: "pay", o })} aria-label={`Bayar ${o.bill.name}`} className="grid min-h-11 place-items-center"><span className="rounded-full bg-brand px-3.5 py-1.5 text-xs font-semibold text-white">Bayar</span></button>}
      </span>
    </li>
  );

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

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Card tile className="!p-5">
            {next ? (
              <button type="button" onClick={() => selectDay(next.date)} className="flex w-full items-center gap-4 text-left">
                <BrandLogo brand={brandOf(next.bill)} name={next.bill.name} size={56} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-ink-2">Pembayaran berikutnya</span>
                  <span className="block font-display text-[26px] font-bold leading-tight text-ink">{countdown(next.daysLeft)}</span>
                  <span className="block truncate text-sm text-ink-2">{next.bill.name}, <span className="num">{rupiah(next.amount)}</span></span>
                </span>
              </button>
            ) : <p className="text-sm text-ink-2">Tidak ada pembayaran yang dijadwalkan.</p>}
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-ink/10 pt-3">
              <div><dt className="text-xs text-ink-2">Total {monthLabel(month)}</dt><dd className="num text-[17px] font-semibold">{rupiah(monthTotal)}</dd><dd className="num text-xs text-ink-2">{rupiah(monthPaid)} dibayar</dd></div>
              <div><dt className="text-xs text-ink-2">Rata-rata per bulan</dt><dd className="num text-[17px] font-semibold">{rupiah(active.reduce((s, b) => s + monthlyCost(b), 0))}</dd><dd className="text-xs text-ink-2">{active.length} langganan aktif</dd></div>
            </dl>
          </Card>

          {isAdmin && active.length > 0 && (
            <button type="button" onClick={() => setReviewing(true)} className="press group relative block w-full overflow-hidden rounded-[2rem] pt-[76px] text-left" aria-label={`Tinjau ${active.length} langganan`}>
              {[...active].sort((a, b) => yearlyCost(b) - yearlyCost(a)).slice(0, 3).reverse().map((b, i, all) => (
                <span key={b.id} aria-hidden className="absolute inset-x-0 h-32 rounded-t-[1.75rem] px-4 pt-2.5 text-sm font-semibold text-[#fff] shadow-[inset_0_1.5px_1px_-.5px_rgba(255,255,255,.5)] transition-transform duration-500 group-hover:-translate-y-1" style={{ top: i * 25 + (3 - all.length) * 25, marginInline: (all.length - 1 - i) * 11, background: brandTint(brandOf(b), b.name) }}>
                  <span className="block truncate text-xs leading-none">{b.name}</span>
                </span>
              ))}
              <span data-hue="violet" className="tile flex items-center gap-3 rounded-[2rem] p-5">
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-semibold leading-tight">Tinjau langganan</span>
                  <span className="block text-[13px]">Lihat satu per satu, lalu jeda yang tidak perlu</span>
                </span>
                <span className="orb size-11 shrink-0" aria-hidden><ArrowUpRight size={20} /></span>
              </span>
            </button>
          )}

          {overdue.length > 0 && <ListSection onNavy title={`Terlambat (${overdue.length})`}><ListGroup>
            {(allOverdue ? overdue : overdue.slice(-3)).map(occurrenceRow)}
            {overdue.length > 3 && <li><button type="button" aria-expanded={allOverdue} onClick={() => setAllOverdue(!allOverdue)} className="flex min-h-[52px] w-full items-center px-4 text-[15px] font-semibold text-brand">{allOverdue ? "Tampilkan 3 terbaru saja" : `Lihat ${overdue.length - 3} yang lebih lama`}</button></li>}
          </ListGroup></ListSection>}

          <Calendar month={month} selected={date} today={today} occurrences={inMonth} brands={brands} onMonth={setMonth} onSelect={setDate} />

          {date.startsWith(month) && (
            <section aria-live="polite">
              <ListSection onNavy title={date === today ? `Hari ini, ${formatDate(date)}` : formatDate(date)}>
                <ListGroup>
                  {onDay.map(occurrenceRow)}
                  {!onDay.length && <li className="px-4 py-3.5 text-sm text-ink-2">Tidak ada tagihan di tanggal ini.</li>}
                  {!onDay.length && isAdmin && date >= today && <li><button type="button" onClick={() => setDialog({ type: "form", bill: null })} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-[15px] font-semibold text-brand"><Plus size={18} aria-hidden /> Tambah langganan di tanggal ini</button></li>}
                </ListGroup>
              </ListSection>
            </section>
          )}
        </div>

        <div className="space-y-5">
          <ReminderToggle />
          <section className="space-y-3" aria-label="Daftar langganan">
            <Segmented onNavy label="Status langganan" value={tab} onChange={setTab} options={[{ value: "active", label: `Aktif (${active.length})` }, { value: "paused", label: `Dijeda (${paused.length})` }]} />
            <ListGroup>
              {listed.map((b) => {
                const n = nextOccurrence(b, paid, today);
                const content = (
                  <button type="button" onClick={() => setDialog({ type: "detail", bill: b })} className="block w-full">
                    <RowContent
                      icon={<BrandLogo brand={brandOf(b)} name={b.name} size={40} />} title={b.name}
                      subtitle={[b.paused_at ? "Dijeda" : n ? formatDate(n.date) : null, sourceOf(b)?.name].filter(Boolean).join(", ")}
                      value={<span className="text-right"><span className="block font-semibold text-ink">{rupiah(b.amount)}</span><span className="block text-xs">{b.frequency === "yearly" ? "per tahun" : "per bulan"}</span></span>}
                    />
                  </button>
                );
                return isAdmin ? (
                  <SwipeRow key={b.id} label={b.name} actions={[
                    { label: "Ubah", icon: Pencil, tone: "edit", onAction: () => setDialog({ type: "form", bill: b }) },
                    { label: b.paused_at ? "Lanjut" : "Jeda", icon: b.paused_at ? Play : Pause, tone: "archive", onAction: () => togglePause(b) },
                    { label: "Hapus", icon: Trash2, tone: "delete", onAction: () => setDialog({ type: "delete", bill: b }) },
                  ]}>{content}</SwipeRow>
                ) : <li key={b.id}>{content}</li>;
              })}
              {!listed.length && <li className="px-4 py-4 text-sm text-ink-2">{tab === "active" ? "Semua langganan sedang dijeda." : "Tidak ada yang dijeda."}</li>}
            </ListGroup>
          </section>
          <SpendCard bills={bills} paid={paid} brands={brands} today={today} />
        </div>
      </div>

      {formSheet()}
      {reviewing && active.length + paused.length > 0 && <ReviewFlow bills={active} paid={paid} brands={brands} today={today} onClose={(message) => { setReviewing(false); if (message) setNotice({ ok: true, message }); }} />}

      <Sheet open={!!detail} onClose={close} title={detail?.name ?? ""}>
        {detail && (
          <div className="space-y-4 pt-1">
            <div className="flex items-center gap-4 px-1">
              <BrandLogo brand={brandOf(detail)} name={detail.name} size={64} />
              <p><span className="num block font-display text-2xl font-bold">{rupiah(detail.amount)}</span><span className="text-sm text-ink-2">{detail.frequency === "yearly" ? "per tahun" : "per bulan"}</span></p>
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
            {detailOpen && <Button className="w-full" onClick={() => setDialog({ type: "pay", o: detailOpen })}>Bayar {formatDate(detailOpen.date)}</Button>}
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

      <Sheet open={dialog?.type === "pay"} onClose={close} title={dialog?.type === "pay" ? `Bayar ${dialog.o.bill.name}` : ""}>
        {dialog?.type === "pay" && <PayForm key={`${dialog.o.bill.id}:${dialog.o.period}`} bill={{ ...dialog.o.bill, period: dialog.o.period, dueDate: dialog.o.date }} note={countdown(dialog.o.daysLeft)} accounts={accounts.filter((a) => a.kind !== "loan")} onDone={done} />}
      </Sheet>

      <ConfirmSheet
        open={dialog?.type === "delete"} onClose={close} pending={pending}
        title={dialog?.type === "delete" ? `Hapus “${dialog.bill.name}”?` : ""}
        message="Jadwal dan riwayatnya hilang dari kalender dan grafik langganan. Transaksi yang sudah tercatat tetap ada. Pilih Jeda bila hanya berhenti sementara."
        confirmLabel="Hapus langganan" onConfirm={() => dialog?.type === "delete" && run(deleteBill, { id: dialog.bill.id })}
      />
      <ConfirmSheet
        open={dialog?.type === "unpay"} onClose={close} pending={pending} tone="archive"
        title={dialog?.type === "unpay" ? `Batalkan tanda lunas “${dialog.o.bill.name}”?` : ""}
        message="Transaksi pembayarannya ikut dibatalkan (tetap terlihat di riwayat audit)."
        confirmLabel="Batalkan tanda lunas" onConfirm={() => dialog?.type === "unpay" && dialog.o.payment && run(unpayBill, { payment_id: dialog.o.payment.id })}
      />
    </>
  );
}
