import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getBrands, getCategories } from "@/lib/queries";
import { todayJakarta } from "@/lib/format";
import { Alert, PageHeader } from "@/components/ui";
import { SubscriptionsView } from "./subscriptions-view";

export const metadata = { title: "Langganan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tanggal?: string; tinjau?: string }> }) {
  const [session, sp, { bills, payments, upgraded }, accounts, categories, brands] = await Promise.all([getSession(), searchParams, getBillsData(), getAccounts(), getCategories(), getBrands()]);
  if (!upgraded) {
    return (
      <>
        <PageHeader title="Langganan" />
        <Alert tone="warn" title="Langganan belum aktif">Jalankan file migrasi 20261231000000_cards_subscriptions.sql di Supabase SQL Editor, lalu muat ulang halaman ini.</Alert>
      </>
    );
  }
  const subs = bills.filter((b) => b.kind === "subscription");
  const ids = new Set(subs.map((b) => b.id));
  const today = todayJakarta();
  const date = sp.tanggal && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(sp.tanggal) ? sp.tanggal : today;
  return (
    <SubscriptionsView
      key={date} // tautan pengingat membuka tanggalnya langsung
      bills={subs} payments={payments.filter((p) => ids.has(p.bill_id))} accounts={accounts} categories={categories} brands={brands}
      today={today} initialDate={date} isAdmin={session.role === "admin"} startReview={sp.tinjau === "1" && subs.some((b) => !b.paused_at)}
    />
  );
}
