import { PageHeader } from "@/components/ui";
import { TransactionsView, type TxnSearchParams } from "@/components/app/transactions-view";
import { CategoryBreakdown } from "@/components/app/category-breakdown";

export const metadata = { title: "Pemasukan" };

export default async function Page({ searchParams }: { searchParams: Promise<TxnSearchParams> }) {
  return (
    <>
      <PageHeader title="Pemasukan" description="Gaji, usaha, freelance, investasi, bonus, dan pemasukan lain." />
      <div className="space-y-4">
        <CategoryBreakdown type="income" />
        <TransactionsView searchParams={await searchParams} fixedType="income" basePath="/pemasukan" />
      </div>
    </>
  );
}
