import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getAccounts, getCategories } from "@/lib/queries";
import { todayJakarta } from "@/lib/format";
import type { AppRow } from "@/lib/tagihan/match";
import { StatementMatcher } from "./statement-matcher";

export const metadata = { title: "Cocokkan tagihan" };

const MAX_ROWS = 1000;

export default async function Page({ searchParams }: { searchParams: Promise<{ akun?: string }> }) {
  const [{ akun }, session, accounts, categories, supabase] = await Promise.all([searchParams, getSession(), getAccounts(), getCategories(), createClient()]);
  const card = accounts.find((a) => a.id === akun && a.kind === "credit_card" && !a.archived_at);
  if (!card) redirect("/");
  const [{ data, error }, waiting] = await Promise.all([
    supabase.from("transactions").select("id, type, occurred_on, description, amount, category_id, account_id, to_account_id").eq("status", "confirmed")
      .or(`account_id.eq.${card.id},to_account_id.eq.${card.id}`).order("occurred_on", { ascending: false }).limit(MAX_ROWS),
    supabase.from("notification_inbox").select("id", { count: "exact", head: true }).eq("status", "pending").eq("account_id", card.id), // migrasi belum dijalankan: dianggap kosong
  ]);
  if (error) throw error;
  const rows: AppRow[] = data.map((t) => ({
    id: t.id, date: String(t.occurred_on), amount: Number(t.amount), category_id: t.category_id,
    description: t.description || (t.type === "transfer" ? "Transfer" : "Transaksi"),
    credit: t.type === "income" || (t.type === "transfer" && t.to_account_id === card.id),
  }));
  return (
    <div className="mx-auto max-w-xl">
      <Link href={`/?akun=${card.id}`} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-on-canvas"><ChevronLeft size={18} aria-hidden /> {card.name}</Link>
      <h1 className="mb-4 font-display text-2xl font-bold tracking-tight text-on-canvas">Cocokkan tagihan</h1>
      <StatementMatcher
        card={{ id: card.id, name: card.name, last4: card.last4, balance: card.balance, opening: card.opening_balance, limit: card.credit_limit }}
        rows={rows} oldest={data.length === MAX_ROWS ? rows.at(-1)!.date : null} lastPayer={data.find((t) => t.type === "transfer" && t.to_account_id === card.id)?.account_id ?? null}
        payers={accounts.filter((a) => !a.is_liability && !a.archived_at).map((a) => ({ id: a.id, name: a.name }))}
        categories={categories.filter((c) => !c.archived_at).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
        waiting={waiting.count ?? 0} isAdmin={session.role === "admin"} today={todayJakarta()}
      />
    </div>
  );
}
