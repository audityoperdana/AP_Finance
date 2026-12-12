"use client";

import { useActionState, useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { IconTile, ListGroup, ListSection } from "@/components/ios";
import { copyBudgetFromPrevious, saveBudget } from "@/app/(app)/actions";
import { categoryIcon, groupTone } from "@/lib/category-icons";
import { formatNumber, parseRupiahInput, rupiah } from "@/lib/format";

interface Row { id: string; name: string; group: string; budget: number; prevSpent: number }

export function BudgetEditor({ month, prevMonth, prevName, rows }: { month: string; prevMonth: string; prevName: string; rows: Row[] }) {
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
    <div className="space-y-6">
      <form action={copyAction}>
        <input type="hidden" name="month" value={month} />
        <input type="hidden" name="prev_month" value={prevMonth} />
        <ListGroup>
          <li>
            <button type="submit" disabled={copying} className="flex min-h-[52px] w-full items-center gap-3.5 pl-4 text-[15px] font-medium text-brand disabled:opacity-60">
              <Copy size={20} aria-hidden /> {copying ? "Menyalin…" : `Salin batas dari ${prevName}`}
            </button>
          </li>
        </ListGroup>
        {copyState?.error && <div className="mt-2"><Alert tone="neg">{copyState.error}</Alert></div>}
      </form>

      <form action={action} className="space-y-6">
        <input type="hidden" name="month" value={month} />
        {groups.map(([group, list]) => {
          const tone = groupTone(group);
          return (
            <ListSection key={group} title={group} onNavy>
              <ListGroup>
                {list.map((r) => (
                  <li key={r.id} className="flex min-h-[60px] items-center gap-3.5 pl-4 pr-4">
                    <IconTile icon={categoryIcon(r.name, r.group)} fg={tone.fg} bg={tone.bg} />
                    <label htmlFor={`b-${r.id}`} className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-ink">{r.name}</span>
                      <span className="num block text-xs text-ink-2">bulan lalu {rupiah(r.prevSpent)}</span>
                    </label>
                    <span className="flex w-[8.5rem] shrink-0 items-center gap-1 border-b border-ink/15 focus-within:border-brand">
                      <span className="text-[15px] text-ink-2" aria-hidden>Rp</span>
                      <input
                        id={`b-${r.id}`}
                        name={`line:${r.id}`}
                        inputMode="numeric"
                        value={values[r.id] ?? ""}
                        onChange={(e) => { const n = parseRupiahInput(e.target.value); setValues((v) => ({ ...v, [r.id]: n ? formatNumber(n) : "" })); }}
                        placeholder="0"
                        className="num block min-h-11 w-full bg-transparent text-right text-[15px] text-ink placeholder:text-ink-2/60 focus:outline-none"
                      />
                    </span>
                  </li>
                ))}
              </ListGroup>
            </ListSection>
          );
        })}
        <div className="glass sticky bottom-[calc(env(safe-area-inset-bottom)+6.25rem)] z-10 flex items-center justify-between gap-3 rounded-[20px] py-2.5 pl-4 pr-2.5 lg:bottom-4">
          <div className="min-w-0">
            <p className="text-xs text-ink-2">Total anggaran</p>
            <p className="num truncate text-[17px] font-semibold text-ink">{rupiah(total)}</p>
          </div>
          <Button type="submit" disabled={pending} className="shrink-0 rounded-full">{pending ? "Menyimpan…" : "Simpan"}</Button>
        </div>
        {state?.error && <Alert tone="neg">{state.error}</Alert>}
      </form>
      {state?.ok && <Alert tone="pos">Anggaran tersimpan. Perubahan hanya berlaku untuk bulan ini.</Alert>}
    </div>
  );
}
