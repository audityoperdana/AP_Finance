import { getAccounts, getBillsData } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { todayJakarta } from "@/lib/format";
import { cycleLabel, cycleOf, indexPayments, monthlyCost, nextOccurrence } from "@/lib/subscriptions";
import { isCardKind } from "@/lib/types";

export interface CardDetail {
  subscriptions: { id: string; name: string; brand: string | null; amount: number; per: string; next: string | null }[];
  monthly: number;
  /** Uang masuk dan keluar bulan ini, transfer ikut dihitung */
  flow: { in: number; out: number };
  recent: { id: string; label: string; date: string; amount: number; incoming: boolean }[];
}

/** Rincian tiap kartu untuk tumpukan kartu di Beranda: arus bulan ini, transaksi terakhir, dan langganannya. */
export async function getCardDetails(): Promise<Record<string, CardDetail>> {
  const [accounts, bills, supabase] = await Promise.all([getAccounts(), getBillsData(), createClient()]);
  const cards = accounts.filter((a) => isCardKind(a.kind) && !a.archived_at);
  if (!cards.length) return {};
  const today = todayJakarta();
  const paid = indexPayments(bills.payments);
  const active = bills.bills.filter((b) => b.kind === "subscription" && !b.paused_at);
  const ids = cards.map((a) => a.id).join(",");
  const [monthTx, ...recent] = await Promise.all([
    supabase.from("transactions").select("type, amount, account_id, to_account_id").eq("status", "confirmed").gte("occurred_on", `${today.slice(0, 7)}-01`).lte("occurred_on", today).or(`account_id.in.(${ids}),to_account_id.in.(${ids})`),
    ...cards.map((a) => supabase.from("transactions").select("id, type, amount, occurred_on, description, to_account_id")
      .eq("status", "confirmed").or(`account_id.eq.${a.id},to_account_id.eq.${a.id}`).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(4)),
  ]);

  const flow = new Map(cards.map((a) => [a.id, { in: 0, out: 0 }]));
  for (const t of monthTx.data ?? []) {
    const from = flow.get(t.account_id as string), to = flow.get(t.to_account_id as string);
    if (from) from[t.type === "income" ? "in" : "out"] += Number(t.amount);
    if (t.type === "transfer" && to) to.in += Number(t.amount);
  }
  return Object.fromEntries(cards.map((a, i) => {
    const subs = active.filter((b) => b.pay_from_account_id === a.id);
    return [a.id, {
      subscriptions: subs.map((b) => ({ id: b.id, name: b.name, brand: b.brand, amount: b.amount, per: cycleLabel(cycleOf(b)), next: nextOccurrence(b, paid, today)?.date ?? null })).sort((x, y) => (x.next ?? "9").localeCompare(y.next ?? "9")),
      monthly: subs.reduce((s, b) => s + monthlyCost(b), 0),
      flow: flow.get(a.id)!,
      recent: (recent[i].data ?? []).map((t) => ({ id: t.id as string, label: (t.description as string | null) || (t.type === "transfer" ? "Transfer" : "Transaksi"), date: String(t.occurred_on), amount: Number(t.amount), incoming: t.type === "income" || (t.type === "transfer" && t.to_account_id === a.id) })),
    }];
  }));
}
