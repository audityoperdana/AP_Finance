import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getCategories } from "@/lib/queries";
import { buildBillViews, DEBT_KINDS, type Bill, type BillPayment } from "@/lib/bills";
import { currentMonthKey, rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL } from "@/lib/types";
import { Alert, PageHeader } from "@/components/ui";
import { BillsBoard } from "@/components/app/bills-board";

export const metadata = { title: "Cicilan & Kartu" };

export default async function Page() {
  const session = await getSession();
  const [{ bills, payments, missing }, accounts, categories] = await Promise.all([getBillsData(), getAccounts(), getCategories()]);
  const monthKey = currentMonthKey();
  const views = buildBillViews((bills as Bill[]).filter((b) => DEBT_KINDS.includes(b.kind)), payments as BillPayment[], monthKey);
  const liabilities = accounts.filter((a) => a.is_liability && !a.archived_at);
  const totalDebt = liabilities.reduce((s, a) => s + Math.max(0, -a.balance), 0);
  return (
    <>
      <PageHeader title="Cicilan & Kartu" description="Kartu kredit, paylater, dan cicilan pinjaman, lengkap dengan jatuh tempo dan sisa tenor." />
      {liabilities.length > 0 && (
        <div className="mx-auto mb-6 max-w-2xl">
          <div className="glass rounded-[20px] px-4 py-3">
            <p className="text-xs text-ink-2">Total utang di akun kartu & pinjaman</p>
            <p className="num font-display text-xl font-bold text-warn">{rupiah(totalDebt)}</p>
            <p className="mt-1 truncate text-xs text-ink-2">{liabilities.map((a) => `${a.name} (${ACCOUNT_KIND_LABEL[a.kind]}) ${rupiah(Math.max(0, -a.balance))}`).join(" · ")}</p>
          </div>
        </div>
      )}
      {missing ? (
        <Alert tone="warn" title="Cicilan belum aktif">Jalankan file migrasi 20261213000000_bills_wishlist.sql di Supabase SQL Editor, lalu muat ulang halaman ini.</Alert>
      ) : (
        <BillsBoard
          monthKey={monthKey}
          bills={views}
          accounts={accounts}
          categories={categories}
          isAdmin={session.role === "admin"}
          sections={[
            { kind: "credit_card", hint: "Hubungkan ke akun kartu kredit agar pembayaran dicatat sebagai transfer (utang turun), bukan pengeluaran ganda." },
            { kind: "paylater", hint: "Shopee PayLater, GoPayLater, Kredivo, Akulaku, dan sejenisnya. Isi tenor untuk melihat sisa cicilan." },
            { kind: "instalment", hint: "KPR, kendaraan, gadget, pinjaman bank." },
          ]}
        />
      )}
    </>
  );
}
