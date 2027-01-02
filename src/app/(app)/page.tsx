import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getBrands, getCategories, getMembers } from "@/lib/queries";
import { getCardDetails } from "@/lib/card-details";
import { BILL_KIND_LABEL, buildBillViews, statusLabel } from "@/lib/bills";
import { daysBetween, indexPayments, payRows, type PayRowData } from "@/lib/subscriptions";
import { addMonths, currentMonthKey, daysInMonth, monthLabel, monthStart, rupiah, todayJakarta } from "@/lib/format";
import { isCardKind, isSpendable, type Transaction } from "@/lib/types";
import { ButtonLink, EmptyState } from "@/components/ui";
import { CategoryDonut } from "@/components/lazy-charts";
import { DotChart } from "@/components/tiles";
import { TransactionList } from "@/components/app/transaction-list";
import { QuickActions } from "@/components/app/quick-actions";
import { PayList } from "@/components/app/pay-list";
import { FoldTabs } from "@/components/home/fold-tabs";
import { HomeDeck } from "@/components/home/home-deck";
import { NotifDeck } from "@/components/home/notif-deck";
import { cardsWithNumber } from "./kartu/actions";
import type { InboxItem } from "./otomatis/inbox-list";

export const metadata = { title: "Beranda" };

const SOON = 7; // hari

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ akun?: string }> }) {
  const [{ akun }, session, supabase] = await Promise.all([searchParams, getSession(), createClient()]);
  const today = todayJakarta();
  const month = currentMonthKey();
  const first = monthStart(month), next = monthStart(addMonths(month, 1));

  const [accounts, categories, members, billsData, brands, details, numbered, summaryRes, catRes, budgetRes, progressRes, recentRes, dailyRes, notifRes] = await Promise.all([
    getAccounts(), getCategories(), getMembers(), getBillsData(), getBrands(), getCardDetails(), cardsWithNumber(),
    supabase.from("monthly_summary").select("income, expense").eq("month", first).maybeSingle(),
    supabase.from("monthly_category_totals").select("category_name, total").eq("month", first).eq("type", "expense").order("total", { ascending: false }),
    supabase.from("budgets").select("total_amount").eq("month", first).maybeSingle(),
    supabase.from("budget_progress").select("category_name, budget, spent").eq("month", first),
    supabase.from("transactions").select("*").order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(6),
    supabase.from("transactions").select("occurred_on, amount").eq("type", "expense").eq("status", "confirmed").gte("occurred_on", first).lt("occurred_on", next),
    supabase.from("notification_inbox").select("id, source, body, type, amount, occurred_on, description, account_id, category_id, reason").eq("status", "pending").order("created_at", { ascending: false }).limit(20), // migrasi belum dijalankan: dianggap kosong
  ]);

  // ---- Saldo (dipisah tegas: tersedia / tabungan / utang)
  const active = accounts.filter((a) => !a.archived_at || a.balance !== 0);
  const sum = (list: typeof accounts) => list.reduce((s, a) => s + a.balance, 0);
  const income = Number(summaryRes.data?.income ?? 0), expense = Number(summaryRes.data?.expense ?? 0);
  const budget = Number(budgetRes.data?.total_amount ?? 0);
  const alerts = (progressRes.data ?? [])
    .map((p) => ({ name: p.category_name as string, pct: Number(p.budget) > 0 ? Math.round((Number(p.spent) / Number(p.budget)) * 100) : 0 }))
    .filter((p) => p.pct >= 80)
    .sort((a, b) => b.pct - a.pct);

  // ---- Perlu dibayar: langganan dan tagihan yang terlambat atau jatuh dalam 7 hari, ditambah yang dibayar hari ini (bisa dibatalkan)
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name;
  const isSub = (kind: string) => billsData.upgraded && kind === "subscription";
  const subRows = payRows(billsData.bills.filter((b) => isSub(b.kind)), indexPayments(billsData.payments), today, (b) => (b.pay_from_account_id ? `dari ${accountName(b.pay_from_account_id)}` : ""))
    .filter((r) => r.paymentId || daysBetween(today, r.date) <= SOON);
  const billRows = buildBillViews(billsData.bills.filter((b) => !isSub(b.kind)), billsData.payments).flatMap<PayRowData>((b) => {
    const paidToday = b.status === "paid" && b.paidThisPeriod?.paid_on === today;
    if (!paidToday && !(b.status === "overdue" || ((b.status === "due_soon" || b.status === "upcoming") && b.daysLeft <= SOON))) return [];
    return [{ key: `${b.id}:${b.period}`, billId: b.id, period: b.period, date: b.dueDate, name: b.name, brand: null, amount: Number(paidToday ? b.paidThisPeriod!.amount : b.amount), sub: paidToday ? "Dibayar hari ini" : `${statusLabel(b)}, ${BILL_KIND_LABEL[b.kind].toLowerCase()}`, late: b.daysLeft <= 0, paymentId: paidToday ? b.paidThisPeriod!.id : null, accountId: b.pay_from_account_id, liabilityId: b.liability_account_id }];
  });
  const due = [...subRows, ...billRows].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  // ---- Pengeluaran
  const catTotals = (catRes.data ?? []).map((c) => ({ name: c.category_name as string, value: Number(c.total) }));
  const donut = catTotals.length > 7 ? [...catTotals.slice(0, 6), { name: "Lainnya", value: catTotals.slice(6).reduce((s, c) => s + c.value, 0) }] : catTotals;
  const todayDay = Number(today.slice(8, 10));
  const daily = new Array<number>(32).fill(0);
  for (const t of dailyRes.data ?? []) daily[Number(String(t.occurred_on).slice(8, 10))] += Number(t.amount);
  const recent = (recentRes.data ?? []) as Transaction[];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <h1 className="sr-only">Beranda, ringkasan {monthLabel(month)}</h1>
      <HomeDeck
        key={akun ?? "saldo"}
        initial={akun}
        hero={{
          available: sum(active.filter((a) => isSpendable(a.kind))), income, expense, budget, remaining: budget - expense,
          savings: sum(active.filter((a) => a.kind === "savings")), debt: active.filter((a) => a.is_liability).reduce((s, a) => s + Math.max(0, -a.balance), 0), alerts,
        }}
        cards={accounts.filter((a) => isCardKind(a.kind) && !a.archived_at)}
        others={accounts.filter((a) => !isCardKind(a.kind) && !a.archived_at)}
        details={details} brands={brands} members={members} numbered={numbered}
        categories={categories.filter((c) => !c.archived_at).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))} waiting={(notifRes.data ?? []).map((n) => n.account_id as string | null)}
        isAdmin={session.role === "admin"}
      />

      <div className="space-y-5">
        <QuickActions />

        {accounts.length === 0 && <EmptyState title="Mulai dari akun pertama" body="Tambahkan rekening, dompet digital, atau uang tunai beserta saldo awalnya." action={session.role === "admin" && <ButtonLink href="/pengaturan#akun">Tambah akun</ButtonLink>} />}

        {!notifRes.error && (
          <NotifDeck
            items={notifRes.data.map((n) => ({ ...n, amount: Number(n.amount) })) as InboxItem[]}
            accounts={accounts.filter((a) => !a.archived_at).map((a) => ({ id: a.id, name: a.name }))}
            categories={categories.filter((c) => !c.archived_at).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
          />
        )}

        {due.length > 0 && (
          <section aria-labelledby="due-title">
            <div className="mb-1 flex min-h-9 items-center justify-between gap-3 px-1">
              <h2 id="due-title" className="text-[15px] font-semibold">Perlu dibayar</h2>
              <p className="num text-sm text-on-canvas-2">{rupiah(due.reduce((s, r) => s + (r.paymentId ? 0 : r.amount), 0))}</p>
            </div>
            <PayList
              rows={due.slice(0, 5)} accounts={accounts} brands={brands}
              footer={due.length > 5 && <li><Link href={subRows.length >= billRows.length ? "/langganan" : "/tagihan"} className="flex min-h-[52px] items-center justify-between px-4 text-[15px] font-semibold">{due.length - 5} lainnya <ChevronRight size={18} className="text-ink-2" aria-hidden /></Link></li>}
            />
            <p className="mt-1.5 px-1 text-xs text-on-canvas-2">Geser ke kanan kalau sudah dibayar. Geser lagi untuk membatalkan.</p>
          </section>
        )}

        <FoldTabs
          closed label="Pengeluaran bulan ini"
          heading={<div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-[15px] font-semibold">Pengeluaran</h2><p className="num text-[15px] font-semibold">{rupiah(expense)}</p></div>}
          tabs={[
            {
              id: "hari", label: "Per hari", content: (
                <div data-hue="violet" className="text-brand">
                  <DotChart values={Array.from({ length: daysInMonth(month) }, (_, i) => (i + 1 <= todayDay ? daily[i + 1] : null))} label={`Pengeluaran per hari di ${monthLabel(month)}. Tertinggi ${rupiah(Math.max(...daily))}.`} />
                  <p className="mt-3 text-sm text-ink-2">Rata-rata <span className="num font-semibold text-ink">{rupiah(Math.round(expense / todayDay))}</span> per hari</p>
                </div>
              ),
            },
            { id: "kategori", label: "Per kategori", content: donut.length ? <CategoryDonut data={donut} /> : <p className="py-3 text-sm text-ink-2">Belum ada pengeluaran bulan ini.</p> },
            {
              id: "terbaru", label: "Terbaru", content: recent.length ? (
                <>
                  <TransactionList items={recent} accounts={accounts} categories={categories} members={members} />
                  <Link href="/transaksi" className="flex min-h-11 items-center justify-between text-sm font-semibold">Semua transaksi <ChevronRight size={18} className="text-ink-2" aria-hidden /></Link>
                </>
              ) : <p className="py-3 text-sm text-ink-2">Belum ada transaksi. Tekan tombol + untuk mencatat yang pertama.</p>,
            },
          ]}
        />
      </div>
    </div>
  );
}
