"use client";

import type { ComponentType } from "react";
import { openQuickAdd } from "@/lib/quick-add";
import type { Hue } from "./nav-items";
import { IncomeIcon, SpendIcon, TransferIcon, VoiceIcon } from "./quick-icons";

function Action({ hue, icon: Icon, label, hint, onClick }: { hue: Hue; icon: ComponentType; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={hint} data-hue={hue} className="press glass flex min-w-0 flex-col items-center gap-2 rounded-[18px] px-1 pb-2.5 pt-3 font-medium">
      <span className="lit size-11" aria-hidden><Icon /></span>
      <span className="max-w-full whitespace-nowrap text-[clamp(9.5px,2.8vw,12px)] text-ink">{label}</span>
    </button>
  );
}

/** Pindai struk ada di lembar Catat transaksi (tombol +). */
export function QuickActions() {
  return (
    <div className="grid grid-cols-4 gap-2.5" role="group" aria-label="Aksi cepat">
      <Action hue="red" icon={SpendIcon} label="Pengeluaran" onClick={() => openQuickAdd("expense")} />
      <Action hue="green" icon={IncomeIcon} label="Pemasukan" onClick={() => openQuickAdd("income")} />
      <Action hue="blue" icon={TransferIcon} label="Transfer" onClick={() => openQuickAdd("transfer")} />
      <Action hue="violet" icon={VoiceIcon} label="Suara" hint="Catat dengan suara" onClick={() => openQuickAdd("expense", "voice")} />
    </div>
  );
}
