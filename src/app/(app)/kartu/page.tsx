import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getBrands, getMembers } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { todayJakarta } from "@/lib/format";
import { indexPayments, monthlyCost, nextOccurrence } from "@/lib/subscriptions";
import { isCardKind } from "@/lib/types";
import { CardsView, type CardDetail } from "./cards-view";

export const metadata = { title: "Kartu & Rekening" };

export default async function Page({ searchParams }: { searchParams: Promise<{ akun?: string }> }) {
  const [session, sp, accounts, brands, members, bills, supabase] = await Promise.all([getSession(), searchParams, getAccounts(), getBrands(), getMembers(), getBillsData(), createClient()]);
  const cards = accounts.filter((a) => isCardKind(a.kind) && !a.archived_at);
  const today = todayJakarta();
  const paid = indexPayments(bills.payments);
  const active = bills.bills.filter((b) => b.kind === "subscription" && !b.paused_at);

  const ids = cards.map((a) => a.id).join(",");
  const monthTx = ids ? supabase.from("transactions").select("type, amount, account_id, to_account_id").eq("status", "confirmed").gte("occurred_on", `${today.slice(0, 7)}-01`).lte("occurred_on", today).or(`account_id.in.(${ids}),to_account_id.in.(${ids})`) : null;
  const recent = await Promise.all(cards.map(async (a) => {
    const { data } = await supabase.from("transactions").select("id, type, amount, occurred_on, description, category_id, account_id, to_account_id")
      .eq("status", "confirmed").or(`account_id.eq.${a.id},to_account_id.eq.${a.id}`).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(4);
    return data ?? [];
  }));

  const flow = new Map(cards.map((a) => [a.id, { in: 0, out: 0 }]));
  for (const t of (await monthTx)?.data ?? []) {
    const from = flow.get(t.account_id as string), to = flow.get(t.to_account_id as string);
    if (from) from[t.type === "income" ? "in" : "out"] += Number(t.amount);
    if (t.type === "transfer" && to) to.in += Number(t.amount);
  }

  const details: Record<string, CardDetail> = Object.fromEntries(cards.map((a, i) => {
    const subs = active.filter((b) => b.pay_from_account_id === a.id);
    return [a.id, {
      subscriptions: subs.map((b) => ({ id: b.id, name: b.name, brand: b.brand, amount: b.amount, frequency: b.frequency, next: nextOccurrence(b, paid, today)?.date ?? null })).sort((x, y) => (x.next ?? "9").localeCompare(y.next ?? "9")),
      monthly: subs.reduce((s, b) => s + monthlyCost(b), 0),
      flow: flow.get(a.id)!,
      recent: recent[i].map((t) => ({ id: t.id as string, label: (t.description as string | null) || (t.type === "transfer" ? "Transfer" : "Transaksi"), date: String(t.occurred_on), amount: Number(t.amount), incoming: t.type === "income" || (t.type === "transfer" && t.to_account_id === a.id) })),
    }];
  }));

  return <CardsView cards={cards} brands={brands} members={members} details={details} familyName={session.familyName} isAdmin={session.role === "admin"} initialId={sp.akun} />;
}
