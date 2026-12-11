"use client";

import { useActionState, useMemo, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { copyBudgetFromPrevious, saveBudget } from "@/app/(app)/actions";
import { formatNumber, parseRupiahInput, rupiah } from "@/lib/format";

interface Row { id: string; name: string; group: string; budget: number; prevSpent: number }

export function BudgetEditor({ month, prevMonth, rows }: { month: string; prevMonth: string; rows: Row[] }) {
  const [state, action, pending] = useActionState(saveBudget, undefined);
  const [copyState, copyAction, copying] = useActionState(copyBudgetFromPrevious, undefined);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.id, r.budget ? formatNumber(r.budget) : ""])));
  const total = useMemo(() => Object.values(values).reduce((s, v) => s + parseRupiahInput(v), 0), [values]);
  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) m.set(r.group, [...(m.get(r.group) ?? []), r]);
    return [...m.entries()];
  }, [rows]);

  return (
    <div className="space-y-4">
      <form action={copyAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="month" value={month} />
        <input type="hidden" name="prev_month" value={prevMonth} />
        <Button type="submit" variant="secondary" disabled={copying}>{copying ? "Menyalin…" : "Salin anggaran bulan lalu"}</Button>
        {copyState?.error && <span className="text-sm text-neg" role="alert">{copyState.error}</span>}
        {copyState?.ok && <span className="text-sm text-pos" role="status">Disalin. Muat ulang untuk melihat angka.</span>}
      </form>

      <form action={action} className="space-y-5">
        <input type="hidden" name="month" value={month} />
        {groups.map(([group, list]) => (
          <fieldset key={group}>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">{group}</legend>
            <div className="divide-y divide-line rounded-2xl border border-line">
              {list.map((r) => (
                <div key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-3 py-2 sm:grid-cols-[1fr_160px_170px]">
                  <label htmlFor={`b-${r.id}`} className="text-sm font-medium">{r.name}</label>
                  <span className="num hidden text-right text-xs text-ink-2 sm:block">bln lalu {rupiah(r.prevSpent)}</span>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-2" aria-hidden>Rp</span>
                    <input
                      id={`b-${r.id}`}
                      name={`line:${r.id}`}
                      inputMode="numeric"
                      value={values[r.id] ?? ""}
                      onChange={(e) => { const n = parseRupiahInput(e.target.value); setValues((v) => ({ ...v, [r.id]: n ? formatNumber(n) : "" })); }}
                      placeholder="0"
                      className="num block min-h-11 w-36 rounded-xl border border-[#7c8799] bg-surface pl-9 pr-3 text-right text-[15px] sm:w-full"
                      aria-describedby={`p-${r.id}`}
                    />
                    <span id={`p-${r.id}`} className="sr-only">Pengeluaran bulan lalu {rupiah(r.prevSpent)}</span>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 shadow-md lg:bottom-4">
          <p className="text-sm">Total anggaran: <strong className="num">{rupiah(total)}</strong></p>
          <div className="flex items-center gap-3">
            {state?.error && <span className="text-sm text-neg" role="alert">{state.error}</span>}
            {state?.ok && <span className="text-sm text-pos" role="status">Tersimpan</span>}
            <Button type="submit" disabled={pending}>{pending ? "Menyimpan…" : "Simpan anggaran"}</Button>
          </div>
        </div>
      </form>
      {state?.ok && <Alert tone="pos">Anggaran tersimpan. Perubahan hanya berlaku untuk bulan ini; bulan lain tidak berubah.</Alert>}
    </div>
  );
}
