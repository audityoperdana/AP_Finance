import Link from "next/link";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CalendarClock, Landmark, PiggyBank, User, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getCategories, getMembers } from "@/lib/queries";
import { buildBillViews, DEBT_KINDS, statusLabel, type Bill, type BillPayment } from "@/lib/bills";
import { addMonths, currentMonthKey, daysInMonth, monthLabel, monthShort, monthStart, rupiah, todayJakarta } from "@/lib/format";
import { isSpendable, type Transaction } from "@/lib/types";
import { Badge, ButtonLink, Card, CardHeader, EmptyState, Progress, budgetStatus } from "@/components/ui";
import { CashFlowChart, CategoryDonut, IncomeExpenseChart, SavingsChart, SpendTrendChart } from "@/components/charts";
import { CatatButton } from "@/components/app/quick-actions";
import { TransactionList } from "@/components/app/transaction-list";
import { QuickActions } from "@/components/app/quick-actions";
import { ChartTabs } from "@/components/app/chart-tabs";
import { ListGroup, RowContent } from "@/components/ios";
import { BellTile } from "@/components/app/notif-tiles";
import { CheckCircle2, ChevronRight, Circle } from "lucide-react";

export const metadata = { title: "Beranda" };

export default async function Dashboard() {
  const session = await getSession();
  const supabase = await createClient();
  const [accounts, categories, members, billsData] = await Promise.all([getAccounts(), getCategories(), getMembers(), getBillsData()]);
  const billViews = buildBillViews(billsData.bills as Bill[], billsData.payments as BillPayment[]);
  const upcomingBills = billViews
    .filter((b) => b.status === "overdue" || b.status === "due_soon" || b.status === "upcoming")
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 4);

  const month = currentMonthKey();
  const prevMonth = addMonths(month, -1);
  const firstOfRange = monthStart(addMonths(month, -5));
  const nextMonthStart = monthStart(addMonths(month, 1));

  const savingsIds = accounts.filter((a) => a.kind === "savings").map((a) => a.id);

  const [summaryRes, catRes, budgetRes, progressRes, recentRes, trendRes, savingsTxRes, invitesRes, notifRes] = await Promise.all([
    supabase.from("monthly_summary").select("month, income, expense").gte("month", firstOfRange).lt("month", nextMonthStart),
    supabase.from("monthly_category_totals").select("category_name, total").eq("month", monthStart(month)).eq("type", "expense").order("total", { ascending: false }),
    supabase.from("budgets").select("total_amount").eq("month", monthStart(month)).maybeSingle(),
    supabase.from("budget_progress").select("category_name, budget, spent").eq("month", monthStart(month)),
    supabase.from("transactions").select("*").order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(6),
    supabase.from("transactions").select("occurred_on, amount, type").in("type", ["income", "expense"]).eq("status", "confirmed").gte("occurred_on", monthStart(prevMonth)).lt("occurred_on", nextMonthStart),
    savingsIds.length
      ? supabase.from("transactions").select("type, amount, occurred_on, account_id, to_account_id").eq("status", "confirmed").or(`account_id.in.(${savingsIds.join(",")}),to_account_id.in.(${savingsIds.join(",")})`)
      : Promise.resolve({ data: [] as { type: string; amount: number; occurred_on: string; account_id: string; to_account_id: string | null }[] }),
    supabase.from("family_invites").select("id", { count: "exact", head: true }),
    supabase.from("notification_inbox").select("id", { count: "exact" }).eq("status", "pending").limit(1), // migrasi belum dijalankan: dianggap 0
  ]);

  // ---- Ringkasan saldo (dipisah tegas: tersedia / tabungan / utang)
  const active = accounts.filter((a) => !a.archived_at || a.balance !== 0);
  const available = active.filter((a) => isSpendable(a.kind)).reduce((s, a) => s + a.balance, 0);
  const savings = active.filter((a) => a.kind === "savings").reduce((s, a) => s + a.balance, 0);
  const debt = active.filter((a) => a.is_liability).reduce((s, a) => s + Math.max(0, -a.balance), 0);
  const netWorth = active.reduce((s, a) => s + a.balance, 0);

  const summaries = new Map((summaryRes.data ?? []).map((r) => [String(r.month).slice(0, 7), { income: Number(r.income), expense: Number(r.expense) }]));
  const thisMonth = summaries.get(month) ?? { income: 0, expense: 0 };
  const lastMonth = summaries.get(prevMonth) ?? { income: 0, expense: 0 };
  const chartData = Array.from({ length: 6 }, (_, i) => {
    const k = addMonths(month, i - 5);
    const s = summaries.get(k) ?? { income: 0, expense: 0 };
    return { label: monthShort(k), ...s };
  });

  const budgetTotal = Number(budgetRes.data?.total_amount ?? 0);
  const budgetUsedPct = budgetTotal > 0 ? (thisMonth.expense / budgetTotal) * 100 : 0;
  const remainingBudget = budgetTotal - thisMonth.expense;
  const bStatus = budgetStatus(budgetUsedPct);
  const alerts = (progressRes.data ?? [])
    .map((p) => ({ name: p.category_name as string, budget: Number(p.budget), spent: Number(p.spent) }))
    .filter((p) => p.budget > 0 && p.spent / p.budget >= 0.8)
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget);

  // ---- Komposisi pengeluaran (top 6 + lainnya)
  const catTotals = (catRes.data ?? []).map((c) => ({ name: c.category_name as string, value: Number(c.total) }));
  const donut = catTotals.length > 7 ? [...catTotals.slice(0, 6), { name: "Lainnya", value: catTotals.slice(6).reduce((s, c) => s + c.value, 0) }] : catTotals;

  // ---- Tren pengeluaran kumulatif harian: bulan ini vs bulan lalu
  const today = todayJakarta();
  const todayDay = Number(today.slice(8, 10));
  const dailyCur = new Array(32).fill(0);
  const dailyPrev = new Array(32).fill(0);
  const dailyNet = new Array(32).fill(0);
  for (const t of trendRes.data ?? []) {
    const d = Number(String(t.occurred_on).slice(8, 10));
    const amt = Number(t.amount);
    const isCur = String(t.occurred_on).startsWith(month);
    if (isCur) dailyNet[d] += t.type === "income" ? amt : -amt;
    if (t.type !== "expense") continue;
    if (isCur) dailyCur[d] += amt;
    else dailyPrev[d] += amt;
  }
  let accNet = 0;
  const cashFlow = Array.from({ length: daysInMonth(month) }, (_, i) => {
    const day = i + 1;
    accNet += dailyNet[day];
    return { day, net: day <= todayDay ? accNet : null };
  });
  const maxDay = Math.max(daysInMonth(month), daysInMonth(prevMonth));
  let accCur = 0, accPrev = 0;
  const trend = Array.from({ length: maxDay }, (_, i) => {
    const day = i + 1;
    accCur += dailyCur[day];
    accPrev += dailyPrev[day];
    return { day, current: day <= todayDay ? accCur : null, previous: day <= daysInMonth(prevMonth) ? accPrev : null };
  });

  // ---- Pertumbuhan tabungan: saldo akhir 6 bulan terakhir
  const savingsOpening = accounts.filter((a) => a.kind === "savings").reduce((s, a) => s + a.opening_balance, 0);
  const savingsSeries = Array.from({ length: 6 }, (_, i) => {
    const k = addMonths(month, i - 5);
    const end = monthStart(addMonths(k, 1));
    let v = savingsOpening;
    for (const t of savingsTxRes.data ?? []) {
      if (String(t.occurred_on) >= end) continue;
      const amt = Number(t.amount);
      if (savingsIds.includes(t.account_id)) v += t.type === "income" ? amt : -amt;
      if (t.type === "transfer" && t.to_account_id && savingsIds.includes(t.to_account_id)) v += amt;
    }
    return { label: monthShort(k), value: v };
  });

  const recent = (recentRes.data ?? []) as Transaction[];
  const steps = [
    { done: accounts.length > 0, label: "Tambah akun & saldo awal", hint: "Kas, rekening, tabungan, kartu kredit", href: "/pengaturan#akun" },
    { done: members.length > 1 || (invitesRes.count ?? 0) > 0, label: "Undang pasangan", hint: "Masing-masing punya akun sendiri", href: "/anggota" },
    { done: !!budgetRes.data, label: "Atur anggaran bulan ini", hint: "Peringatan otomatis di 80/90/100%", href: "/anggaran" },
    { done: recent.length > 0, label: "Catat transaksi pertama", hint: "Tekan Pengeluaran atau Pemasukan di atas", href: null },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  const expenseDelta = lastMonth.expense > 0 ? ((thisMonth.expense - lastMonth.expense) / lastMonth.expense) * 100 : null;

  const donutContent = donut.length ? <CategoryDonut data={donut} /> : <EmptyState title="Belum ada pengeluaran bulan ini" />;
  const trendContent = <SpendTrendChart data={trend} currentLabel={monthLabel(month)} previousLabel={monthLabel(prevMonth)} />;
  const savingsContent = savingsIds.length ? <SavingsChart data={savingsSeries} /> : <EmptyState title="Belum ada akun tabungan" body="Tambahkan akun berjenis Tabungan di Pengaturan." />;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Sapaan + saldo (tata letak gaya dompet) */}
      <section aria-labelledby="hero-title" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex flex-col justify-between gap-3 py-1 text-white">
          <span className="glass-dark grid size-12 place-items-center rounded-full" aria-hidden><User size={22} /></span>
          <div>
            <p className="text-sm text-white/90">Halo, {session.displayName}</p>
            <h1 className="font-display text-xl font-bold leading-tight tracking-tight sm:text-2xl">Ringkasan {monthLabel(month)}</h1>
          </div>
        </div>
        <Card className="!p-4">
          <h2 id="hero-title" className="flex items-center gap-1.5 text-xs font-medium text-ink-2"><Wallet size={14} aria-hidden />Saldo tersedia</h2>
          <p className="num font-display mt-1 text-lg font-bold leading-tight text-ink sm:text-2xl">{rupiah(available)}</p>
          <p className="mt-1 text-xs text-ink-2">Kas, bank & dompet digital</p>
          <p className={`num mt-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${thisMonth.income - thisMonth.expense >= 0 ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg"}`}>
            {thisMonth.income - thisMonth.expense >= 0 ? "+" : "−"}{rupiah(Math.abs(thisMonth.income - thisMonth.expense))} bulan ini
          </p>
        </Card>
        <CatatButton />
        <Card className="!p-4">
          <dl className="space-y-2">
            <div>
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2"><PiggyBank size={14} className="text-pos" aria-hidden />Tabungan</dt>
              <dd className="num text-base font-semibold text-ink">{rupiah(savings)}</dd>
            </div>
            <div className="border-t border-line pt-2">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2"><Landmark size={14} className="text-warn" aria-hidden />Utang</dt>
              <dd className="num text-base font-semibold text-ink">{rupiah(debt)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] text-ink-2">Kekayaan bersih <span className="num font-semibold text-ink">{rupiah(netWorth)}</span></p>
        </Card>
      </section>

      {!!notifRes.count && (
        <ListGroup>
          <li>
            <Link href="/otomatis" className="block hover:bg-ink/5">
              <RowContent icon={<BellTile />} title={`${notifRes.count} notifikasi perlu dicek`} subtitle="Belum dicatat, menunggu jawaban Anda" chevron />
            </Link>
          </li>
        </ListGroup>
      )}

      <QuickActions scanEnabled={Boolean(process.env.GEMINI_API_KEY)} />

      {/* Arus kas bulan ini */}
      <Card aria-labelledby="cf-title">
        <CardHeader id="cf-title" title="Arus kas" subtitle={`${monthLabel(month)} · akumulasi harian, transfer tidak dihitung`} />
        <dl className="mb-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-pos-soft/70 p-3">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-pos"><ArrowDownLeft size={14} aria-hidden />Pemasukan</dt>
            <dd className="num mt-0.5 font-semibold text-ink">{rupiah(thisMonth.income)}</dd>
          </div>
          <div className="rounded-2xl bg-neg-soft/70 p-3">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-neg"><ArrowUpRight size={14} aria-hidden />Pengeluaran</dt>
            <dd className="num mt-0.5 font-semibold text-ink">{rupiah(thisMonth.expense)}</dd>
          </div>
        </dl>
        {thisMonth.income || thisMonth.expense ? <CashFlowChart data={cashFlow} /> : <EmptyState title="Belum ada transaksi bulan ini" body="Grafik muncul setelah pemasukan atau pengeluaran pertama dicatat." />}
      </Card>

      {doneCount < steps.length && (
        <Card aria-labelledby="setup-title" className="border-brand/20">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 id="setup-title" className="font-display text-base font-bold">Siapkan keuangan keluarga</h2>
              <p className="text-sm text-ink-2">{doneCount} dari {steps.length} langkah selesai</p>
            </div>
            <div className="w-28"><Progress value={(doneCount / steps.length) * 100} tone="brand" label="Kemajuan persiapan" /></div>
          </div>
          <ol className="-mx-1 divide-y divide-ink/10">
            {steps.map((st, i) => {
              const body = (
                <>
                  {st.done ? <CheckCircle2 size={22} className="shrink-0 text-pos" aria-hidden /> : <Circle size={22} className="shrink-0 text-ink-3" aria-hidden />}
                  <span className="min-w-0">
                    <span className={`block text-sm font-semibold ${st.done ? "text-ink-2 line-through" : ""}`}>{i + 1}. {st.label}</span>
                    <span className="block text-xs text-ink-2">{st.done ? "Selesai" : st.hint}</span>
                  </span>
                </>
              );
              return (
                <li key={st.label}>
                  {st.href && !st.done ? (
                    <Link href={st.href} className="flex min-h-[56px] items-center gap-3 rounded-xl px-1 py-2 hover:bg-brand-soft">{body}<ChevronRight size={18} className="ml-auto shrink-0 text-ink-2" aria-hidden /></Link>
                  ) : (
                    <div className="flex min-h-[56px] items-center gap-3 px-1 py-2">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Anggaran */}
        <Card aria-labelledby="budget-title">
          <CardHeader id="budget-title" title="Sisa anggaran bulan ini" action={<Link href="/anggaran" className="text-sm font-semibold text-brand hover:underline">Kelola</Link>} />
          {budgetTotal > 0 ? (
            <>
              <p className={`num font-display text-2xl font-bold ${remainingBudget < 0 ? "text-neg" : "text-ink"}`}>{rupiah(remainingBudget)}</p>
              <p className="mb-3 text-sm text-ink-2">dari {rupiah(budgetTotal)} · terpakai {Math.round(budgetUsedPct)}%</p>
              <Progress value={budgetUsedPct} tone={bStatus.tone} label="Pemakaian anggaran bulan ini" />
              <div className="mt-2"><Badge tone={bStatus.tone}>{bStatus.label}</Badge></div>
              {alerts.length > 0 && (
                <ul className="mt-4 space-y-2" aria-label="Peringatan anggaran">
                  {alerts.slice(0, 4).map((a) => {
                    const pct = (a.spent / a.budget) * 100;
                    const st = budgetStatus(pct);
                    return (
                      <li key={a.name} className="flex items-center gap-2 text-sm">
                        <AlertTriangle size={16} className={st.tone === "warn" ? "text-warn" : "text-neg"} aria-hidden />
                        <span className="flex-1 truncate">{a.name}</span>
                        <Badge tone={st.tone}>{Math.round(pct)}%</Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : (
            <EmptyState title="Anggaran belum diatur" body="Atur batas per kategori agar mendapat peringatan di 80%, 90%, dan 100%." action={<ButtonLink href="/anggaran" variant="secondary">Atur anggaran</ButtonLink>} />
          )}
        </Card>

        {/* Pemasukan vs pengeluaran */}
        <Card className="lg:col-span-2" aria-labelledby="ie-title">
          <CardHeader
            id="ie-title"
            title="Pemasukan vs pengeluaran"
            subtitle="6 bulan terakhir · transfer antar akun tidak dihitung"
            action={
              expenseDelta !== null ? (
                <Badge tone={expenseDelta > 0 ? "warn" : "pos"}>
                  Pengeluaran {expenseDelta > 0 ? "naik" : "turun"} {Math.abs(Math.round(expenseDelta))}% vs bulan lalu
                </Badge>
              ) : undefined
            }
          />
          <IncomeExpenseChart data={chartData} />
        </Card>
      </div>

      {/* Ponsel: grafik dalam tab agar tidak perlu menggulir jauh */}
      <div className="lg:hidden">
        <ChartTabs
          tabs={[
            { id: "kategori", label: "Kategori", title: "Pengeluaran per kategori", subtitle: monthLabel(month), content: donutContent },
            { id: "tren", label: "Tren", title: "Tren pengeluaran", subtitle: "Akumulasi harian, bulan ini vs bulan lalu", content: trendContent },
            { id: "tabungan", label: "Tabungan", title: "Pertumbuhan tabungan", subtitle: "Saldo akun tabungan, akhir bulan", content: savingsContent },
          ]}
        />
      </div>
      <div className="hidden gap-5 lg:grid lg:grid-cols-3">
        <Card aria-labelledby="cat-title">
          <CardHeader id="cat-title" title="Pengeluaran per kategori" subtitle={monthLabel(month)} />
          {donutContent}
        </Card>
        <Card aria-labelledby="trend-title">
          <CardHeader id="trend-title" title="Tren pengeluaran" subtitle="Akumulasi harian vs bulan lalu" />
          {trendContent}
        </Card>
        <Card aria-labelledby="sav-title">
          <CardHeader id="sav-title" title="Pertumbuhan tabungan" subtitle="Saldo akun tabungan, akhir bulan" />
          {savingsContent}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" aria-labelledby="recent-title">
          <CardHeader id="recent-title" title="Transaksi terbaru" action={<Link href="/transaksi" className="text-sm font-semibold text-brand hover:underline">Lihat semua</Link>} />
          {recent.length ? (
            <TransactionList items={recent} accounts={accounts} categories={categories} members={members} groupByDay />
          ) : (
            <EmptyState title="Belum ada transaksi" body="Tekan tombol + untuk mencatat pemasukan atau pengeluaran pertama." />
          )}
        </Card>
        <div className="space-y-5">
          <Card aria-labelledby="bills-title">
            <CardHeader id="bills-title" title="Tagihan mendatang" action={<Link href="/tagihan" className="text-sm font-semibold text-brand hover:underline">Semua</Link>} />
            {upcomingBills.length ? (
              <ul className="-mx-1 divide-y divide-ink/10">
                {upcomingBills.map((b) => (
                  <li key={b.id}>
                    <Link href={DEBT_KINDS.includes(b.kind) ? "/utang" : "/tagihan"} className="flex min-h-[56px] items-center gap-3 rounded-xl px-1 py-2 hover:bg-brand-soft">
                      <CalendarClock size={20} className={b.status === "overdue" ? "shrink-0 text-neg" : b.status === "due_soon" ? "shrink-0 text-warn" : "shrink-0 text-brand"} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{b.name}</span>
                        <span className={`block text-xs ${b.status === "overdue" ? "font-semibold text-neg" : b.status === "due_soon" ? "font-semibold text-warn" : "text-ink-2"}`}>{statusLabel(b)}</span>
                      </span>
                      <span className="num text-sm font-semibold">{rupiah(b.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-2">{billViews.length ? "Semua tagihan bulan ini sudah lunas." : "Belum ada tagihan. Tambahkan listrik, internet, kartu kredit, atau paylater agar diingatkan sebelum jatuh tempo."}</p>
            )}
          </Card>
        </div>
      </div>

      <Card aria-labelledby="accts-title">
        <CardHeader id="accts-title" title="Akun & saldo" action={<Link href="/pengaturan" className="text-sm font-semibold text-brand hover:underline">Kelola akun</Link>} />
        {accounts.length ? (
          <ul className="-mx-1 divide-y divide-ink/10 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0">
            {accounts.filter((a) => !a.archived_at).map((a) => (
              <li key={a.id} className="flex min-h-[56px] items-center gap-3 px-1 py-2 sm:border-b sm:border-ink/10">
                <span className={`grid size-[30px] shrink-0 place-items-center rounded-[8px] ${a.is_liability ? "bg-warn-soft text-warn" : a.kind === "savings" ? "bg-pos-soft text-pos" : "bg-brand-soft text-brand"}`} aria-hidden>
                  {a.is_liability ? <Landmark size={17} /> : a.kind === "savings" ? <PiggyBank size={17} /> : <Wallet size={17} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{a.name}</span>
                  <span className="block text-xs text-ink-2">{a.is_liability ? "Utang" : a.kind === "savings" ? "Tabungan" : "Tersedia"}</span>
                </span>
                <span className={`num text-sm font-semibold ${a.is_liability && a.balance < 0 ? "text-warn" : a.balance < 0 ? "text-neg" : ""}`}>
                  {a.is_liability ? rupiah(Math.max(0, -a.balance)) : rupiah(a.balance)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Belum ada akun" />
        )}
      </Card>
    </div>
  );
}
