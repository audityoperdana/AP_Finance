import { PageHeader } from "@/components/ui";
import { TransactionsView, type TxnSearchParams } from "@/components/app/transactions-view";

export const metadata = { title: "Pemasukan" };

export default async function Page({ searchParams }: { searchParams: Promise<TxnSearchParams> }) {
  return (
    <>
      <PageHeader title="Pemasukan" />
      <TransactionsView searchParams={await searchParams} fixedType="income" basePath="/pemasukan" />
    </>
  );
}
