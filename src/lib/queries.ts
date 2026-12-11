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
