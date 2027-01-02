import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { ListGroup, RowContent } from "@/components/ios";
import { chipBrand, looksLikeTopup, type Elsewhere } from "@/lib/emoney";
import { rupiah, todayJakarta } from "@/lib/format";
import { getAccounts, getBrands, getCategories } from "@/lib/queries";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { AppRow } from "@/lib/tagihan/match";
import { AddChip } from "./add-chip";
import { ChipMatcher } from "./chip-matcher";

export const metadata = { title: "E-money & Flazz" };

const MAX_ROWS = 500;
const TITLE = "font-display text-2xl font-bold tracking-tight text-on-canvas";

export default async function Page({ searchParams }: { searchParams: Promise<{ akun?: string }> }) {
  const [{ akun }, session, accounts, categories, brands, supabase] = await Promise.all([searchParams, getSession(), getAccounts(), getCategories(), getBrands(), createClient()]);
  const cards = accounts.filter((a) => !a.archived_at && chipBrand(a));
  const card = cards.find((a) => a.id === akun);
  const isAdmin = session.role === "admin";
  if (!card) return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className={TITLE}>E-money & Flazz</h1>
      {cards.length > 0 && (
        <ListGroup>
          {cards.map((a) => (
            <li key={a.id}><Link href={`/kartu/emoney?akun=${a.id}`} className="block hover:bg-ink/5"><RowContent icon={<BrandLogo brand={brands.find((b) => b.slug === chipBrand(a))} name={a.name} size={38} />} title={a.name} subtitle="Saldo di aplikasi ini" value={<span className="font-semibold text-ink">{rupiah(a.balance)}</span>} chevron /></Link></li>
          ))}
        </ListGroup>
      )}
      {isAdmin ? <AddChip brands={brands} first={cards.length === 0} /> : !cards.length && <p className="text-[15px] text-on-canvas-2">Belum ada kartu. Administrator dapat menambahkannya.</p>}
    </div>
  );

  const brand = chipBrand(card)!;
  const since = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10);
  const [{ data, error }, other, waiting] = await Promise.all([
    supabase.from("transactions").select("id, type, occurred_on, description, amount, category_id, account_id, to_account_id").eq("status", "confirmed")
      .or(`account_id.eq.${card.id},to_account_id.eq.${card.id}`).order("occurred_on", { ascending: false }).limit(MAX_ROWS),
    supabase.from("transactions").select("id, occurred_on, description, amount, account_id").eq("status", "confirmed").eq("type", "expense").neq("account_id", card.id).gte("occurred_on", since)
      .or("description.ilike.*top*up*,description.ilike.*flazz*,description.ilike.*money*,description.ilike.*toll*,description.ilike.*isi*").order("occurred_on", { ascending: false }).limit(300),
    supabase.from("notification_inbox").select("id", { count: "exact", head: true }).eq("status", "pending")
      .or(`account_id.eq.${card.id},body.ilike.*${brand === "flazz" ? "flazz" : "money"}*`), // migrasi belum dijalankan: dianggap kosong
  ]);
  if (error) throw error;
  if (other.error) throw other.error;
  const rows: AppRow[] = data.map((t) => ({
    id: t.id, date: String(t.occurred_on), amount: Number(t.amount), category_id: t.category_id,
    description: t.description || (t.type === "transfer" ? "Transfer" : "Transaksi"),
    credit: t.type === "income" || (t.type === "transfer" && t.to_account_id === card.id),
  }));
  const elsewhere: Elsewhere[] = other.data.filter((t) => looksLikeTopup(t.description ?? "", brand))
    .map((t) => ({ id: t.id, date: String(t.occurred_on), amount: Number(t.amount), description: t.description ?? "", account: accounts.find((a) => a.id === t.account_id)?.name ?? "akun lain" }));
  return (
    <div className="mx-auto max-w-xl">
      <Link href="/kartu/emoney" className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-on-canvas"><ChevronLeft size={18} aria-hidden /> E-money & Flazz</Link>
      <h1 className={`mb-4 ${TITLE}`}>{card.name}</h1>
      <ChipMatcher
        key={card.id} card={{ id: card.id, name: card.name, balance: card.balance }} brand={brand} rows={rows} elsewhere={elsewhere}
        lastPayer={data.find((t) => t.type === "transfer" && t.to_account_id === card.id)?.account_id ?? null}
        payers={accounts.filter((a) => !a.archived_at && a.kind !== "loan" && a.id !== card.id).map((a) => ({ id: a.id, name: a.name }))}
        categories={categories.filter((c) => !c.archived_at && c.kind === "expense").map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
        waiting={waiting.count ?? 0} isAdmin={isAdmin} today={todayJakarta()} canScan={Boolean(process.env.GEMINI_API_KEY)}
      />
    </div>
  );
}
