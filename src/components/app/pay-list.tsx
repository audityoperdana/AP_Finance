"use client";

import { useState, useTransition, type ReactNode } from "react";
import clsx from "clsx";
import { Check, ReceiptText } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { IconTile, ListGroup, RowContent, Sheet, SwipeRow, type SwipeAction } from "@/components/ios";
import { Alert } from "@/components/ui";
import { payBill, unpayBill, type ActionResult } from "@/app/(app)/actions";
import type { Brand } from "@/lib/brands";
import { rupiah, todayJakarta } from "@/lib/format";
import type { PayRowData } from "@/lib/subscriptions";
import type { Account } from "@/lib/types";
import { PayForm } from "./bills-board";

/** Bayar atau batalkan dengan satu geseran. Dipakai di Beranda, Langganan, Tagihan, dan Utang. */
export function usePay(accounts: Account[], onResult: (r: ActionResult) => void) {
  const [form, setForm] = useState<PayRowData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const send = (key: string, fn: typeof payBill, fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    setBusy(key);
    start(async () => { const r = await fn(undefined, fd); onResult(r?.ok ? undefined : r); setBusy(null); });
  };
  const usable = accounts.filter((a) => !a.archived_at && a.kind !== "loan");
  const commit = (r: PayRowData) => r.paymentId
    ? { label: "Batalkan", tone: "undo" as const, disabled: busy !== null, onCommit: () => send(r.key, unpayBill, { payment_id: r.paymentId! }) }
    : {
      label: "Dibayar", tone: "done" as const, disabled: busy !== null,
      onCommit: () => {
        // Tanpa sumber bayar yang masih aktif, akunnya ditanyakan dulu.
        if (!usable.some((a) => a.id === r.accountId)) return setForm(r);
        send(r.key, payBill, { bill_id: r.billId, period: r.period, amount: String(r.amount), account_id: r.accountId!, paid_on: todayJakarta(), client_request_id: crypto.randomUUID() });
      },
    };
  const sheet = (
    <Sheet open={form !== null} onClose={() => setForm(null)} title={form ? `Bayar ${form.name}` : ""}>
      {form && <PayForm key={form.key} bill={{ id: form.billId, amount: form.amount, period: form.period, dueDate: form.date, pay_from_account_id: form.accountId, liability_account_id: form.liabilityId }} note={form.sub} accounts={usable} onDone={(r) => { setForm(null); onResult(r); }} />}
    </Sheet>
  );
  return { commit, openForm: setForm, sheet, busy };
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

export function PayList({ rows, accounts, brands, onOpen, actions, footer }: { rows: PayRowData[]; accounts: Account[]; brands: Brand[]; onOpen?: (r: PayRowData) => void; actions?: (r: PayRowData) => SwipeAction[]; footer?: ReactNode }) {
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const pay = usePay(accounts, setNotice);
  return (
    <>
      {notice?.error && <div className="mb-2"><Alert tone="neg">{notice.error}</Alert></div>}
      <ListGroup>
        {rows.map((r) => (
          <SwipeRow key={r.key} label={r.name} commit={pay.commit(r)} actions={actions?.(r)}>
            <button type="button" onClick={() => (onOpen ? onOpen(r) : r.paymentId ? undefined : pay.openForm(r))} className="block w-full">
              <PayRowBody row={r} busy={pay.busy === r.key} icon={r.brand ? <BrandLogo brand={brands.find((b) => b.slug === r.brand)} name={r.name} size={36} /> : <IconTile icon={ReceiptText} fg="#ffffff" bg="#545d7e" className="!size-9 !rounded-[9px]" />} />
            </button>
          </SwipeRow>
        ))}
        {footer}
      </ListGroup>
      {pay.sheet}
    </>
  );
}
