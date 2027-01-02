import { PageHeader } from "@/components/ui";
import { TransactionsView, type TxnSearchParams } from "@/components/app/transactions-view";

export const metadata = { title: "Pengeluaran" };

export default async function Page({ searchParams }: { searchParams: Promise<TxnSearchParams> }) {
  return (
    <>
      <PageHeader title="Pengeluaran" />
      <TransactionsView searchParams={await searchParams} fixedType="expense" basePath="/pengeluaran" />
    </>
  );
}
