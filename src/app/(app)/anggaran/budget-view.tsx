"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { AlertTriangle, Copy, PencilLine, Pencil, Trash2 } from "lucide-react";
import { ConfirmSheet, IconTile, ListGroup, ListSection, Sheet, SwipeRow, inlineInputCls } from "@/components/ios";
import { Alert, Button, Progress, budgetStatus } from "@/components/ui";
import { copyBudgetFromPrevious, deleteBudget, deleteBudgetLine, setBudgetLine, type ActionResult } from "@/app/(app)/actions";
import { categoryIcon, groupTone } from "@/lib/category-icons";
import { formatNumber, parseRupiahInput, rupiah } from "@/lib/format";

export interface BudgetLine { id: string; name: string; group: string; budget: number; spent: number; prevSpent: number }

export function BudgetView({ lines, month, monthKey, monthName, isAdmin }: { lines: BudgetLine[]; month: string; monthKey: string; monthName: string; isAdmin: boolean }) {
  const [editing, setEditing] = useState<BudgetLine | null>(null);
  const [removing, setRemoving] = useState<BudgetLine | null>(null);
  const [removingAll, setRemovingAll] = useState(false);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [pending, startTransition] = useTransition();

  const run = (fn: (s: ActionResult, fd: FormData) => Promise<ActionResult>, fields: Record<string, string>, okText: string, after?: () => void) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    startTransition(async () => {
      const res = await fn(undefined, fd);
      after?.();
      setNotice(res?.error ? res : { ok: true, message: okText });
    });
  };

  const sorted = [...lines].sort((a, b) => b.spent / (b.budget || 1) - a.spent / (a.budget || 1));

  return (
    <div className="space-y-6">
      {notice?.error && <Alert tone="neg">{notice.error}</Alert>}
      {notice?.ok && <Alert tone="pos">{notice.message}</Alert>}

      {sorted.length === 0 && <Alert tone="brand" title="Anggaran ini belum punya kategori">Pilih “Atur semua kategori” untuk mengisi batas, atau hapus anggaran bulan ini.</Alert>}
      {sorted.length > 0 && <ListSection onNavy title="Per kategori" footer={isAdmin ? "Geser kategori ke kiri untuk mengubah nominal atau menghapusnya dari anggaran bulan ini." : undefined}>
        <ListGroup>
          {sorted.map((l) => {
            const p = l.budget > 0 ? (l.spent / l.budget) * 100 : 0;
            const st = budgetStatus(p);
            const tone = groupTone(l.group);
            const left = l.budget - l.spent;
            const content = (
              <div className="flex gap-3.5 py-3 pl-4 pr-3">
                <IconTile icon={categoryIcon(l.name, l.group)} fg={tone.fg} bg={tone.bg} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-medium text-ink">
                      <span className="truncate">{l.name}</span>
                      {p >= 80 && <AlertTriangle size={15} className={st.tone === "warn" ? "shrink-0 text-warn" : "shrink-0 text-neg"} aria-label={st.label} />}
                    </span>
                    <span className={`num shrink-0 text-[15px] font-semibold ${left < 0 ? "text-neg" : "text-ink"}`}>{left < 0 ? `−${rupiah(-left)}` : rupiah(left)}</span>
                  </div>
                  <div className="my-1.5"><Progress value={p} tone={st.tone} label={`Anggaran ${l.name}`} /></div>
                  <div className="num flex justify-between gap-2 text-xs text-ink-2">
                    <span>{rupiah(l.spent)} dari {rupiah(l.budget)}</span>
                    <span>{left < 0 ? "lebih" : "sisa"} · {Math.round(p)}%</span>
                  </div>
                </div>
              </div>
            );
            return isAdmin ? (
              <SwipeRow
                key={l.id}
                label={l.name}
                actions={[
                  { label: "Ubah", icon: Pencil, tone: "edit", onAction: () => setEditing(l) },
                  { label: "Hapus", icon: Trash2, tone: "delete", onAction: () => setRemoving(l) },
                ]}
              >
                {content}
              </SwipeRow>
            ) : <li key={l.id}>{content}</li>;
          })}
        </ListGroup>
      </ListSection>}

      {isAdmin && (
        <ListGroup>
          <li>
            <Link href={`/anggaran?bulan=${monthKey}&ubah=1`} className="flex min-h-[52px] items-center gap-3.5 pl-4 text-[15px] font-medium text-brand">
              <PencilLine size={20} aria-hidden /> Atur semua kategori
            </Link>
          </li>
          <li>
            <button type="button" onClick={() => setRemovingAll(true)} className="flex min-h-[52px] w-full items-center gap-3.5 pl-4 text-[15px] font-medium text-[#b42318]">
              <Trash2 size={20} aria-hidden /> Hapus anggaran {monthName}
            </button>
          </li>
        </ListGroup>
      )}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing ? `Anggaran ${editing.name}` : "Anggaran"}>
        {editing && <LineEditor key={editing.id} line={editing} month={month} onDone={(msg) => { setEditing(null); setNotice({ ok: true, message: msg }); }} />}
      </Sheet>

      <ConfirmSheet
        open={removing !== null}
        onClose={() => setRemoving(null)}
        pending={pending}
        title={`Hapus “${removing?.name}” dari anggaran?`}
        message={`Hanya untuk ${monthName}. Transaksinya tidak terhapus, hanya tidak lagi punya batas anggaran.`}
        confirmLabel="Hapus dari anggaran"
        onConfirm={() => removing && run(deleteBudgetLine, { month, category_id: removing.id }, `${removing.name} dihapus dari anggaran.`, () => setRemoving(null))}
      />

      <ConfirmSheet
        open={removingAll}
        onClose={() => setRemovingAll(false)}
        pending={pending}
        title={`Hapus seluruh anggaran ${monthName}?`}
        message="Semua batas kategori bulan ini dihapus. Transaksi tidak ikut terhapus, dan Anda bisa membuat atau menyalin anggaran lagi kapan saja."
        confirmLabel="Hapus anggaran"
        onConfirm={() => run(deleteBudget, { month }, `Anggaran ${monthName} dihapus.`, () => setRemovingAll(false))}
      />
    </div>
  );
}

function LineEditor({ line, month, onDone }: { line: BudgetLine; month: string; onDone: (msg: string) => void }) {
  const [state, action, pending] = useActionState(setBudgetLine, undefined);
  const [value, setValue] = useState(formatNumber(line.budget));
  useEffect(() => {
    if (state?.ok) onDone(`Anggaran ${line.name} diperbarui.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form action={action} className="space-y-4 pt-2">
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="category_id" value={line.id} />
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className="flex min-h-[52px] items-center gap-3 px-4">
          <label htmlFor="line-amount" className="w-24 shrink-0 text-[15px]">Batas</label>
          <span className="text-[15px] text-ink-2" aria-hidden>Rp</span>
          <input id="line-amount" name="amount" inputMode="numeric" autoFocus required value={value} onChange={(e) => { const n = parseRupiahInput(e.target.value); setValue(n ? formatNumber(n) : ""); }} className={`num ${inlineInputCls}`} />
        </li>
        <li className="flex min-h-[52px] items-center justify-between gap-3 px-4 text-[15px]">
          <span>Terpakai</span><span className="num text-ink-2">{rupiah(line.spent)}</span>
        </li>
        <li className="flex min-h-[52px] items-center justify-between gap-3 px-4 text-[15px]">
          <span>Bulan lalu</span><span className="num text-ink-2">{rupiah(line.prevSpent)}</span>
        </li>
      </ul>
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
    </form>
  );
}

/** Pilihan awal saat bulan ini belum punya anggaran. */
export function BudgetStart({ month, prevMonth, prevName, monthKey, hasPrev }: { month: string; prevMonth: string; prevName: string; monthKey: string; hasPrev: boolean }) {
  const [state, action, pending] = useActionState(copyBudgetFromPrevious, undefined);
  return (
    <ListSection onNavy title="Mulai anggaran bulan ini" footer={hasPrev ? `Menyalin mengambil semua batas kategori dari ${prevName}. Anda tetap bisa mengubahnya setelah itu.` : `${prevName} belum punya anggaran untuk disalin.`}>
      {state?.error && <div className="mb-3"><Alert tone="neg">{state.error}</Alert></div>}
      <ListGroup>
        <li>
          <form action={action}>
            <input type="hidden" name="month" value={month} />
            <input type="hidden" name="prev_month" value={prevMonth} />
            <button type="submit" disabled={pending || !hasPrev} className="flex min-h-[60px] w-full items-center gap-3.5 pl-4 pr-3 text-left disabled:opacity-50">
              <span className="grid size-[30px] place-items-center rounded-[8px] bg-brand text-white" aria-hidden><Copy size={17} /></span>
              <span className="flex-1">
                <span className="block text-[15px] font-semibold text-ink">{pending ? "Menyalin…" : `Salin dari ${prevName}`}</span>
                <span className="block text-xs text-ink-2">Cara tercepat</span>
              </span>
            </button>
          </form>
        </li>
        <li>
          <Link href={`/anggaran?bulan=${monthKey}&ubah=1`} className="flex min-h-[60px] items-center gap-3.5 pl-4 pr-3">
            <span className="grid size-[30px] place-items-center rounded-[8px] bg-[#475569] text-white" aria-hidden><PencilLine size={17} /></span>
            <span className="flex-1">
              <span className="block text-[15px] font-semibold text-ink">Buat dari awal</span>
              <span className="block text-xs text-ink-2">Isi batas per kategori</span>
            </span>
          </Link>
        </li>
      </ListGroup>
    </ListSection>
  );
}
