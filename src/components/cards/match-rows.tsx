"use client";

import type { ReactNode } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { formatDate, rupiah } from "@/lib/format";

// Baris pencocokan, dipakai tagihan kartu kredit dan kartu e-money.

interface PickProps {
  row: { date: string; time?: string | null; description: string; amount: number; credit: boolean };
  on: boolean; value: string;
  /** true = pilih rekening pembayar, false = pilih kategori */
  pay: boolean; options: { id: string; name: string }[];
  /** Pengganti pilihan, bila barisnya sudah punya pasangan */
  note?: string;
  onToggle: () => void; onPick: (value: string) => void;
}

/** Satu transaksi yang belum tercatat: centang untuk mencatat, lalu kategori atau rekening pembayarnya. */
export function PickRow({ row: r, on, value, pay, options, note, onToggle, onPick }: PickProps) {
  return (
    <li className={clsx("flex items-start gap-3 py-2 pl-2 pr-4", !on && "opacity-70")}>
      <button type="button" role="checkbox" aria-checked={on} aria-label={`Catat ${r.description}`} onClick={onToggle} className="grid size-11 shrink-0 place-items-center"><span className={clsx("grid size-6 place-items-center rounded-[7px] border-2", on ? "border-brand bg-brand text-white" : "border-ink/40")}>{on && <Check size={16} strokeWidth={3} aria-hidden />}</span></button>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex justify-between gap-3"><span className={clsx("min-w-0 truncate text-[15px] font-medium text-ink", !on && "line-through")}>{r.description}</span><Money row={r} /></div>
        <div className="flex items-center justify-between gap-3"><span className="num shrink-0 text-xs text-ink-2">{formatDate(r.date)}{r.time && `, ${r.time}`}</span>
          {on && !note && <select aria-label={`${pay ? "Dibayar dari" : "Kategori"}, ${r.description}`} value={value} onChange={(e) => onPick(e.target.value)} className={clsx("min-h-11 min-w-0 max-w-[65%] truncate bg-transparent text-right text-[13px] font-medium", value ? "text-ink-2" : "text-warn")}>
            <option value="">{pay ? "Dibayar dari?" : "Pilih kategori"}</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>}
        </div>
        {on && note && <p className="pb-1 pt-0.5 text-xs text-ink-2">{note}</p>}
      </div>
    </li>
  );
}

export function Group({ title, count, sum, note, children }: { title: string; count: number; sum?: number; note?: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-1.5 flex items-center justify-between gap-3 px-1"><h2 className="text-[15px] font-semibold text-on-canvas">{title} <span className="num font-normal text-on-canvas-2">{count}</span></h2>{sum !== undefined && <span className="num text-sm text-on-canvas-2">{sum < 0 ? "−" : ""}{rupiah(Math.abs(sum))}</span>}</div>
      <ul className="glass divide-y divide-ink/10 overflow-hidden rounded-[16px]">{children}</ul>
      {note && <p className="mt-1.5 px-1 text-xs text-on-canvas-2">{note}</p>}
    </section>
  );
}

export const Money = ({ row }: { row: { amount: number; credit: boolean } }) => <span className={clsx("num shrink-0 text-[15px] font-semibold", row.credit ? "text-pos" : "text-ink")}>{row.credit ? "+" : "−"}{rupiah(row.amount)}</span>;
