"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, Plus } from "lucide-react";
import { openQuickAdd } from "@/lib/quick-add";

/** Tombol besar "Catat" di kartu atas beranda */
export function CatatButton() {
  return (
    <button
      type="button"
      onClick={() => openQuickAdd("expense")}
      className="glass flex min-h-28 flex-col items-start justify-between rounded-[var(--radius-card)] p-4 text-left transition-transform hover:-translate-y-0.5"
    >
      <span className="grid size-11 place-items-center rounded-full bg-brand text-white shadow-md shadow-brand/30" aria-hidden><Plus size={22} /></span>
      <span>
        <span className="font-display block text-base font-bold text-ink">Catat</span>
        <span className="block text-xs text-ink-2">Transaksi baru</span>
      </span>
    </button>
  );
}

const btn = "glass flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-xs font-semibold text-ink transition-transform hover:-translate-y-0.5";

export function QuickActions({ scanEnabled = true }: { scanEnabled?: boolean }) {
  return (
    <div className={scanEnabled ? "grid grid-cols-4 gap-2" : "grid grid-cols-3 gap-2"} role="group" aria-label="Aksi cepat">
      <button type="button" className={btn} onClick={() => openQuickAdd("expense")}>
        <span className="grid size-9 place-items-center rounded-full bg-neg-soft text-neg" aria-hidden><ArrowUpRight size={18} /></span>
        Pengeluaran
      </button>
      <button type="button" className={btn} onClick={() => openQuickAdd("income")}>
        <span className="grid size-9 place-items-center rounded-full bg-pos-soft text-pos" aria-hidden><ArrowDownLeft size={18} /></span>
        Pemasukan
      </button>
      <button type="button" className={btn} onClick={() => openQuickAdd("transfer")}>
        <span className="grid size-9 place-items-center rounded-full bg-brand text-white" aria-hidden><ArrowLeftRight size={18} /></span>
        Transfer
      </button>
      {scanEnabled && (
      <button type="button" className={btn} onClick={() => openQuickAdd("expense", "scan")}>
        <span className="grid size-9 place-items-center rounded-full bg-warn-soft text-warn" aria-hidden><Camera size={18} /></span>
        Pindai
      </button>
      )}
    </div>
  );
}
