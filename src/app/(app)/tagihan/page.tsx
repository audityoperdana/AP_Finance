import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getCategories } from "@/lib/queries";
import { buildBillViews, RECURRING_KINDS, type Bill, type BillPayment } from "@/lib/bills";
import { currentMonthKey } from "@/lib/format";
import { Alert, PageHeader } from "@/components/ui";
import { BillsBoard } from "@/components/app/bills-board";

export const metadata = { title: "Tagihan Rutin" };

export default async function Page() {
  const session = await getSession();
  const [{ bills, payments, missing }, accounts, categories] = await Promise.all([getBillsData(), getAccounts(), getCategories()]);
  const monthKey = currentMonthKey();
  const views = buildBillViews((bills as Bill[]).filter((b) => RECURRING_KINDS.includes(b.kind)), payments as BillPayment[], monthKey);
  return (
    <>
      <PageHeader title="Tagihan Rutin" description="Listrik, air, internet, sekolah, langganan. Tandai lunas langsung mencatat pengeluarannya." />
      {missing ? (
        <Alert tone="warn" title="Tagihan belum aktif">Jalankan file migrasi 20261213000000_bills_wishlist.sql di Supabase SQL Editor, lalu muat ulang halaman ini.</Alert>
      ) : (
        <BillsBoard
          monthKey={monthKey}
          bills={views}
          accounts={accounts}
          categories={categories}
          isAdmin={session.role === "admin"}
          sections={[
            { kind: "household", hint: "Listrik, air, internet, iuran lingkungan, sekolah, asisten rumah tangga." },
            { kind: "subscription", hint: "Streaming, aplikasi, cloud, keanggotaan." },
            { kind: "other", hint: "Asuransi, arisan, dan tagihan bulanan lain." },
          ]}
        />
      )}
    </>
  );
}
