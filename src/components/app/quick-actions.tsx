"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, Mic, Plus, type LucideIcon } from "lucide-react";
import { openQuickAdd } from "@/lib/quick-add";
import type { Hue } from "./nav-items";

function Action({ hue, icon: Icon, label, onClick }: { hue: Hue; icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press group flex flex-col items-center gap-2 rounded-2xl pb-1 text-xs font-semibold text-on-canvas">
      <span data-hue={hue} className="hue-fill grid h-14 w-full max-w-24 place-items-center rounded-full shadow-[inset_0_1.5px_1px_-.5px_rgba(255,255,255,.55)] group-hover:brightness-110" aria-hidden><Icon size={22} /></span>
      {label}
    </button>
  );
}

export function QuickActions({ scanEnabled = true }: { scanEnabled?: boolean }) {
  return (
    <div className="space-y-3">
    <div className={scanEnabled ? "grid grid-cols-4 gap-2.5" : "grid grid-cols-3 gap-2.5"} role="group" aria-label="Aksi cepat">
      <Action hue="red" icon={ArrowUpRight} label="Pengeluaran" onClick={() => openQuickAdd("expense")} />
      <Action hue="green" icon={ArrowDownLeft} label="Pemasukan" onClick={() => openQuickAdd("income")} />
      <Action hue="violet" icon={ArrowLeftRight} label="Transfer" onClick={() => openQuickAdd("transfer")} />
      {scanEnabled && <Action hue="orange" icon={Camera} label="Pindai" onClick={() => openQuickAdd("expense", "scan")} />}
    </div>
    <button type="button" onClick={() => openQuickAdd("expense", "voice")} className="press glass flex min-h-16 w-full items-center gap-3.5 rounded-[20px] px-4 py-2.5 text-left">
      <span data-hue="violet" className="hue-fill grid size-11 shrink-0 place-items-center rounded-full" aria-hidden><Mic size={20} /></span>
      <span className="min-w-0 leading-tight">
        <span className="block text-[15px] font-semibold text-ink">Catat dengan suara</span>
        <span className="mt-0.5 block text-[13px] text-ink-2">“Beli bensin 50 ribu pakai BCA”</span>
      </span>
    </button>
    </div>
  );
}

/** Tombol bulat di sudut ubin saldo kartu */
export function TransferOrb() {
  return <button type="button" onClick={() => openQuickAdd("transfer")} aria-label="Catat transfer antar akun" className="orb press size-11"><ArrowLeftRight size={19} aria-hidden /></button>;
}
export function AddOrb({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" onClick={onClick} aria-label={label} className="press grid size-11 place-items-center rounded-full bg-[#fff] text-[#121216]"><Plus size={21} aria-hidden /></button>;
}
