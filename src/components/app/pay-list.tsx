"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Check, ChevronRight, ReceiptText, RotateCcw } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { IconTile, ListGroup, RowContent, Sheet, SwipeRow } from "@/components/ios";
import { Alert } from "@/components/ui";
import { payBill, unpayBill, type ActionResult } from "@/app/(app)/actions";
import type { Brand } from "@/lib/brands";
import { rupiah, todayJakarta } from "@/lib/format";
import type { PayRowData } from "@/lib/subscriptions";
import type { Account } from "@/lib/types";
import { PayForm } from "./bills-board";

/** Bayar atau batalkan dengan satu geseran. Dipakai di Beranda, Langganan, Tagihan, dan Utang. */
export function usePay(accounts: Account[], onResult: (r: ActionResult) => void, on: { onPaid?: (r: PayRowData) => void; onFailed?: () => void; onUndone?: () => void } = {}) {
  const [form, setForm] = useState<PayRowData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const send = (key: string, fn: typeof payBill, fields: Record<string, string>, ok?: () => void) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    setBusy(key);
    void fn(undefined, fd).catch((): ActionResult => ({ error: "Belum tersimpan. Periksa koneksi lalu coba lagi." })).then((r) => { onResult(r?.ok ? undefined : r); if (r?.ok) ok?.(); else on.onFailed?.(); setBusy(null); });
  };
  const usable = accounts.filter((a) => !a.archived_at && a.kind !== "loan");
  const direct = (r: PayRowData) => usable.some((a) => a.id === r.accountId);
  const commit = (r: PayRowData) => r.paymentId
    ? { label: "Batalkan", tone: "undo" as const, disabled: busy !== null, onCommit: () => send(r.key, unpayBill, { payment_id: r.paymentId! }, on.onUndone) }
    : {
      label: "Dibayar", tone: "done" as const, disabled: busy !== null,
      onCommit: () => {
        // Tanpa sumber bayar yang masih aktif, akunnya ditanyakan dulu.
        if (!direct(r)) return setForm(r);
        on.onPaid?.(r);
        send(r.key, payBill, { bill_id: r.billId, period: r.period, amount: String(r.amount), account_id: r.accountId!, paid_on: todayJakarta(), client_request_id: crypto.randomUUID() });
      },
    };
  const sheet = (
    <Sheet open={form !== null} onClose={() => setForm(null)} title={form ? `Bayar ${form.name}` : ""}>
      {form && <PayForm key={form.key} bill={{ id: form.billId, amount: form.amount, period: form.period, dueDate: form.date, pay_from_account_id: form.accountId, liability_account_id: form.liabilityId }} note={form.sub} accounts={usable} onDone={(r) => { setForm(null); onResult(r); if (r?.ok) on.onPaid?.(form); }} />}
    </Sheet>
  );
  return { commit, direct, openForm: setForm, formOpen: form !== null, sheet, busy };
}

export function PayRowBody({ row, icon, busy }: { row: PayRowData; icon: ReactNode; busy?: boolean }) {
  const paid = Boolean(row.paymentId);
  return (
    <RowContent
      icon={icon} title={row.name}
      subtitle={<span className={clsx(paid ? "font-medium text-pos" : row.late && "font-medium text-neg")}>{busy ? "Menyimpan…" : paid ? <><Check size={12} strokeWidth={3} className="mr-1 inline align-[-1px]" aria-hidden />{row.sub}</> : row.sub}</span>}
      value={<span className={clsx("font-semibold", paid ? "text-ink-2" : "text-ink")}>{rupiah(row.amount)}</span>}
    />
  );
}

const DUE_SHOWN = 5;
const UNDO_MS = 8000;

/** "Perlu dibayar" di Beranda. Yang sudah dibayar langsung hilang; "Batalkan" tersedia sebentar, sesudahnya lewat halaman asalnya. */
export function DueList({ rows, paid, accounts, brands, moreHref }: { rows: PayRowData[]; /** Dibayar hari ini, untuk pembatalan */ paid: PayRowData[]; accounts: Account[]; brands: Brand[]; moreHref: string }) {
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [last, setLast] = useState<PayRowData | null>(null);
  const [undoing, setUndoing] = useState(false);
  const pay = usePay(accounts, setNotice, {
    onPaid: (r) => { setNotice(undefined); setLast(r); },
    onFailed: () => { setLast(null); setUndoing(false); },
    onUndone: () => { setLast(null); setUndoing(false); },
  });
  const shown = rows.filter((r) => r.key !== last?.key);
  const done = last && paid.find((r) => r.key === last.key);
  const saved = Boolean(done);
  useEffect(() => {
    if (!saved || undoing) return;
    const t = setTimeout(() => setLast(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [saved, undoing]);
  if (!shown.length && !last && !notice?.error && !pay.formOpen) return null;
  return (
    <section aria-label="Perlu dibayar">
      {shown.length > 0 && (
        <div className="mb-1 flex min-h-9 items-center justify-between gap-3 px-1">
          <h2 className="text-[15px] font-semibold">Perlu dibayar</h2>
          <p className="num text-sm text-on-canvas-2">{rupiah(shown.reduce((s, r) => s + r.amount, 0))}</p>
        </div>
      )}
      {notice?.error && <div className="mb-2"><Alert tone="neg">{notice.error}</Alert></div>}
      {shown.length > 0 && (
        <ListGroup>
          {shown.slice(0, DUE_SHOWN).map((r) => (
            <SwipeRow key={r.key} label={r.name} commit={{ ...pay.commit(r), vanish: pay.direct(r) }}>
              <button type="button" onClick={() => pay.openForm(r)} className="block w-full">
                <PayRowBody row={r} icon={r.brand ? <BrandLogo brand={brands.find((b) => b.slug === r.brand)} name={r.name} size={36} /> : <IconTile icon={ReceiptText} fg="#ffffff" bg="#545d7e" className="!size-9" />} />
              </button>
            </SwipeRow>
          ))}
          {shown.length > DUE_SHOWN && <li><Link href={moreHref} className="flex min-h-[52px] items-center justify-between px-4 text-[15px] font-semibold">{shown.length - DUE_SHOWN} lainnya <ChevronRight size={18} className="text-ink-2" aria-hidden /></Link></li>}
        </ListGroup>
      )}
      {last ? (
        <div role="status" className="glass mt-2 flex min-h-12 items-center gap-3 rounded-[12px] pl-4 pr-1.5 text-sm">
          <span className="min-w-0 flex-1 truncate">{undoing ? "Membatalkan" : saved ? "Dibayar" : "Menyimpan"}: {last.name}</span>
          <button type="button" disabled={!done || undoing} onClick={() => { if (done) { setUndoing(true); pay.commit(done).onCommit(); } }} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 font-semibold text-brand disabled:opacity-60"><RotateCcw size={15} aria-hidden /> Batalkan</button>
        </div>
      ) : shown.length > 0 && <p className="mt-1.5 px-1 text-xs text-on-canvas-2">Geser ke kanan kalau sudah dibayar. Barisnya langsung hilang dari sini.</p>}
      {pay.sheet}
    </section>
  );
}
