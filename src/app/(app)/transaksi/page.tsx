import { PageHeader } from "@/components/ui";
import { TransactionsView, type TxnSearchParams } from "@/components/app/transactions-view";

export const metadata = { title: "Transaksi" };

export default async function Page({ searchParams }: { searchParams: Promise<TxnSearchParams> }) {
  return (
    <>
      <PageHeader title="Transaksi" />
      <TransactionsView searchParams={await searchParams} basePath="/transaksi" />
    </>
  );
}
