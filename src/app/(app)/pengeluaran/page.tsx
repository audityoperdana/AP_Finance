import { PageHeader } from "@/components/ui";
import { TransactionsView, type TxnSearchParams } from "@/components/app/transactions-view";
import { CategoryBreakdown } from "@/components/app/category-breakdown";

export const metadata = { title: "Pengeluaran" };

export default async function Page({ searchParams }: { searchParams: Promise<TxnSearchParams> }) {
  return (
    <>
      <PageHeader title="Pengeluaran" description="Semua pengeluaran rumah tangga, anak, transportasi, pribadi, dan kewajiban." />
      <div className="space-y-4">
        <CategoryBreakdown type="expense" />
        <TransactionsView searchParams={await searchParams} fixedType="expense" basePath="/pengeluaran" />
      </div>
    </>
  );
}
