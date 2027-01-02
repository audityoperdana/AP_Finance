import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Bill, BillPayment } from "@/lib/bills";
import { PHOTO_THEME, mergeBrands, type Brand, type CustomBrand } from "@/lib/brands";
import type { Account, Category, Member } from "@/lib/types";

export const getAccounts = cache(async (): Promise<Account[]> => {
  const supabase = await createClient();
  const [{ data, error }, images] = await Promise.all([
    supabase.from("account_balances").select("*").order("name"),
    supabase.from("card_images").select("account_id, updated_at"), // kosong bila migrasi 20270102000000 belum dijalankan
  ]);
  if (error) throw error;
  const photo = new Map((images.data ?? []).map((i) => [i.account_id as string, `/api/kartu/${i.account_id}/gambar?v=${Date.parse(i.updated_at as string)}`]));
  // Kolom kartu belum ada sebelum migrasi 20261231000000 dijalankan.
  const card = { brand: null, last4: null, card_network: null, card_theme: null };
  return (data ?? []).map((a) => ({ ...card, ...a, photo: a.card_theme === PHOTO_THEME ? photo.get(a.id) ?? null : null, balance: Number(a.balance), opening_balance: Number(a.opening_balance) })) as Account[];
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

const BILL_COLS = "id, kind, name, provider, amount, due_day, start_month, total_instalments, category_id, liability_account_id, pay_from_account_id, notes, archived_at";

/** Tagihan aktif + pembayarannya. missing = migrasi tagihan belum dijalankan; upgraded = migrasi kartu & langganan sudah. */
export const getBillsData = cache(async () => {
  const supabase = await createClient();
  const list = (cols: string) => supabase.from("bills").select(cols).is("archived_at", null).order("due_day");
  const SUB_COLS = `${BILL_COLS}, brand, frequency, paused_at, active_from`;
  const [cycles, paysRes] = await Promise.all([
    list(`${SUB_COLS}, cycle_unit, cycle_count, cycle_anchor`),
    supabase.from("bill_payments").select("id, bill_id, period, amount, paid_on, transaction_id").order("period", { ascending: false }).limit(5000),
  ]);
  const full = cycles.error ? await list(SUB_COLS) : cycles; // migrasi 20270102000000 belum dijalankan
  const billsRes = full.error ? await list(BILL_COLS) : full;
  const defaults = { brand: null, frequency: "monthly", paused_at: null, active_from: null };
  const bills = ((billsRes.data ?? []) as unknown as Bill[]).map((b) => ({ ...defaults, ...b, amount: Number(b.amount) }) as Bill);
  return { bills, payments: (paysRes.data ?? []) as BillPayment[], missing: !!billsRes.error, upgraded: !full.error };
});

/** Pustaka logo: bawaan aplikasi + milik keluarga (kosong bila migrasinya belum dijalankan). */
export const getBrands = cache(async (): Promise<Brand[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("brands").select("id, slug, name, kind, logo").order("name");
  return mergeBrands((data ?? []) as CustomBrand[]);
});
