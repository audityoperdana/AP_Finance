import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Account, Category, Member } from "@/lib/types";

export const getAccounts = cache(async (): Promise<Account[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("account_balances").select("*").order("name");
  if (error) throw error;
  return (data ?? []).map((a) => ({ ...a, balance: Number(a.balance), opening_balance: Number(a.opening_balance) })) as Account[];
});

export const getCategories = cache(async (): Promise<Category[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").select("id, kind, group_name, name, is_system, sort_order, archived_at").order("sort_order").order("name");
  if (error) throw error;
  return (data ?? []) as Category[];
});

export const getMembers = cache(async (): Promise<Member[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("family_members").select("user_id, role, display_name, joined_at").order("joined_at");
  if (error) throw error;
  return (data ?? []) as Member[];
});

export function memberName(members: Member[], userId: string | null | undefined) {
  if (!userId) return "—";
  return members.find((m) => m.user_id === userId)?.display_name ?? "Mantan anggota";
}

/** Kategori yang paling sering dipakai 90 hari terakhir (untuk catat cepat). */
export const getFrequentCategoryIds = cache(async (): Promise<string[]> => {
  const supabase = await createClient();
  const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("transactions")
    .select("category_id")
    .eq("status", "confirmed")
    .not("category_id", "is", null)
    .gte("occurred_on", since)
    .limit(2000);
  const counts = new Map<string, number>();
  for (const r of data ?? []) counts.set(r.category_id as string, (counts.get(r.category_id as string) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
});

/** Tagihan aktif + pembayarannya. error = migrasi tahap 2 belum dijalankan. */
export const getBillsData = cache(async () => {
  const supabase = await createClient();
  const [billsRes, paysRes] = await Promise.all([
    supabase.from("bills").select("id, kind, name, provider, amount, due_day, start_month, total_instalments, category_id, liability_account_id, pay_from_account_id, notes, archived_at").is("archived_at", null).order("due_day"),
    supabase.from("bill_payments").select("id, bill_id, period, amount, paid_on, transaction_id"),
  ]);
  return { bills: billsRes.data ?? [], payments: paysRes.data ?? [], missing: !!billsRes.error };
});
