import type { TxnType } from "@/lib/types";

export const QUICK_ADD_EVENT = "kk:quick-add";

export function openQuickAdd(type: TxnType = "expense") {
  window.dispatchEvent(new CustomEvent(QUICK_ADD_EVENT, { detail: { type } }));
}
