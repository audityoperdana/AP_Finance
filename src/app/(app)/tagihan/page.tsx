import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getCategories } from "@/lib/queries";
import { buildBillViews, RECURRING_KINDS } from "@/lib/bills";
import { currentMonthKey } from "@/lib/format";
import Link from "next/link";
import { ListGroup, RowContent } from "@/components/ios";
import { Alert, PageHeader } from "@/components/ui";
import { BillsBoard } from "@/components/app/bills-board";

export const metadata = { title: "Tagihan Rutin" };

export default async function Page() {
  const session = await getSession();
  const [{ bills, payments, missing, upgraded }, accounts, categories] = await Promise.all([getBillsData(), getAccounts(), getCategories()]);
  const monthKey = currentMonthKey();
  const views = buildBillViews(bills.filter((b) => RECURRING_KINDS.includes(b.kind) && !(upgraded && b.kind === "subscription")), payments, monthKey);
  return (
    <>
      <PageHeader title="Tagihan Rutin" description="Listrik, air, internet, sekolah, iuran. Tandai lunas langsung mencatat pengeluarannya." />
      {missing ? (
        <Alert tone="warn" title="Tagihan belum aktif">Jalankan file migrasi 20261213000000_bills_wishlist.sql di Supabase SQL Editor, lalu muat ulang halaman ini.</Alert>
      ) : (
        <>
        {upgraded && (
          <div className="mx-auto mb-6 max-w-2xl">
            <ListGroup>
              <li><Link href="/langganan" className="block hover:bg-brand-soft"><RowContent title="Langganan" subtitle="Streaming, aplikasi, dan cloud punya halaman sendiri" chevron /></Link></li>
            </ListGroup>
          </div>
        )}
        <BillsBoard
          monthKey={monthKey}
          bills={views}
          accounts={accounts}
          categories={categories}
          isAdmin={session.role === "admin"}
          sections={[
            { kind: "household", hint: "Listrik, air, internet, iuran lingkungan, sekolah, asisten rumah tangga." },
            ...(upgraded ? [] : [{ kind: "subscription" as const, hint: "Streaming, aplikasi, cloud, keanggotaan." }]),
            { kind: "other", hint: "Asuransi, arisan, dan tagihan bulanan lain." },
          ]}
        />
        </>
      )}
    </>
  );
}
