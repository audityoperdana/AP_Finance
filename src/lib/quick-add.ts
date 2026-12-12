import type { TxnType } from "@/lib/types";

export const QUICK_ADD_EVENT = "kk:quick-add";

/** single = satu transaksi; multi = beberapa sekaligus; scan = langsung buka pemindai struk */
export type QuickAddMode = "single" | "multi" | "scan";

export function openQuickAdd(type: TxnType = "expense", mode: QuickAddMode = "single") {
  window.dispatchEvent(new CustomEvent(QUICK_ADD_EVENT, { detail: { type, mode } }));
}
