import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getAccounts, getCategories } from "@/lib/queries";
import { PageHeader } from "@/components/ui";
import { Wishlist, type WishItem } from "./wishlist";

export const metadata = { title: "Wishlist" };

export default async function Page() {
  await getSession();
  const supabase = await createClient();
  const [{ data, error }, accounts, categories] = await Promise.all([
    supabase.from("wishlist_items").select("id, name, url, price, notes, status, purchased_at, transaction_id, created_at").order("created_at", { ascending: false }),
    getAccounts(),
    getCategories(),
  ]);
  return (
    <>
      <PageHeader title="Wishlist" description="Barang yang ingin dibeli, lengkap dengan tautan dan harga." />
      <Wishlist items={(data ?? []) as WishItem[]} accounts={accounts} categories={categories} setupNeeded={!!error} />
    </>
  );
}
