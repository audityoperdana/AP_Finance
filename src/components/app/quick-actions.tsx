"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, PieChart } from "lucide-react";
import { openQuickAdd } from "@/lib/quick-add";

const btn = "flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/10 px-2 text-xs font-semibold text-white transition-colors hover:bg-white/15";

export function QuickActions() {
  return (
    <div className="mt-5 grid grid-cols-4 gap-2" role="group" aria-label="Aksi cepat">
      <button type="button" className={btn} onClick={() => openQuickAdd("expense")}>
        <span className="grid size-9 place-items-center rounded-full bg-[#ffb4a8] text-[#5c1009]" aria-hidden><ArrowUpRight size={18} /></span>
        Pengeluaran
      </button>
      <button type="button" className={btn} onClick={() => openQuickAdd("income")}>
        <span className="grid size-9 place-items-center rounded-full bg-[#7ee2b0] text-[#053b22]" aria-hidden><ArrowDownLeft size={18} /></span>
        Pemasukan
      </button>
      <button type="button" className={btn} onClick={() => openQuickAdd("transfer")}>
        <span className="grid size-9 place-items-center rounded-full bg-[#c7d2fe] text-[#1e2a6e]" aria-hidden><ArrowLeftRight size={18} /></span>
        Transfer
      </button>
      <Link href="/anggaran" className={btn}>
        <span className="grid size-9 place-items-center rounded-full bg-[#fde68a] text-[#5c3a04]" aria-hidden><PieChart size={18} /></span>
        Anggaran
      </Link>
    </div>
  );
}
