"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Mic, type LucideIcon } from "lucide-react";
import { openQuickAdd } from "@/lib/quick-add";
import type { Hue } from "./nav-items";

function Action({ hue, icon: Icon, label, hint, onClick }: { hue: Hue; icon: LucideIcon; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={hint} className="press group flex min-w-0 flex-col items-center gap-2 rounded-[13px] pb-1 text-xs font-medium text-on-canvas">
      <span data-hue={hue} className="hue-fill grid h-14 w-full place-items-center rounded-[13px] group-hover:brightness-110" aria-hidden><Icon size={22} /></span>
      <span className="max-w-full whitespace-nowrap text-[clamp(10px,3.05vw,12px)]">{label}</span>
    </button>
  );
}

/** Pindai struk ada di lembar Catat transaksi (tombol +). */
export function QuickActions() {
  return (
    <div className="grid grid-cols-4 gap-2.5" role="group" aria-label="Aksi cepat">
      <Action hue="red" icon={ArrowUpRight} label="Pengeluaran" onClick={() => openQuickAdd("expense")} />
      <Action hue="green" icon={ArrowDownLeft} label="Pemasukan" onClick={() => openQuickAdd("income")} />
      <Action hue="blue" icon={ArrowLeftRight} label="Transfer" onClick={() => openQuickAdd("transfer")} />
      <Action hue="violet" icon={Mic} label="Suara" hint="Catat dengan suara" onClick={() => openQuickAdd("expense", "voice")} />
    </div>
  );
}
