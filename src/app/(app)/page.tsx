import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, CalendarClock, CreditCard, Landmark, PiggyBank, Smartphone, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getAccounts, getBillsData, getBrands, getCategories, getMembers } from "@/lib/queries";
import { buildBillViews, DEBT_KINDS, statusLabel } from "@/lib/bills";
import { countdown, indexPayments, monthlyCost, needsAttention } from "@/lib/subscriptions";
import { addMonths, currentMonthKey, daysInMonth, monthLabel, monthShort, monthStart, rupiah, todayJakarta } from "@/lib/format";
import { isCardKind, isSpendable, type Transaction } from "@/lib/types";
import { Badge, Card, CardHeader, EmptyState, Progress, budgetStatus } from "@/components/ui";
import { CashFlowChart, CategoryDonut, IncomeExpenseChart, SavingsChart, SpendTrendChart } from "@/components/charts";
import { DotChart, MiniBars } from "@/components/tiles";
import { CardCarousel } from "@/components/cards/card-carousel";
import { BrandLogo } from "@/components/brand/brand-logo";
import { TransactionList } from "@/components/app/transaction-list";
import { QuickActions } from "@/components/app/quick-actions";
import { ChartTabs } from "@/components/app/chart-tabs";
import { ListGroup, RowContent } from "@/components/ios";
import { BellTile } from "@/components/app/notif-tiles";
import { CheckCircle2, ChevronRight, Circle } from "lucide-react";

export const metadata = { title: "Beranda" };

const KIND_CHIPS = [
  { kind: "bank", label: "Bank", icon: Landmark, hue: "sky" },
  { kind: "e_wallet", label: "Dompet digital", icon: Smartphone, hue: "teal" },
  { kind: "cash", label: "Kas", icon: Banknote, hue: "green" },
  { kind: "savings", label: "Tabungan", icon: PiggyBank, hue: "amber" },
  { kind: "credit_card", label: "Utang kartu kredit", icon: CreditCard, hue: "pink" },
  { kind: "loan", label: "Sisa pinjaman", icon: Landmark, hue: "violet" },
] as const;

export default async function Dashboard() {
  const session = await getSession();
  const supabase = await createClient();
  const [accounts, categories, members, billsData, brands] = await Promise.all([getAccounts(), getCategories(), getMembers(), getBillsData(), getBrands()]);
  const billViews = buildBillViews(billsData.bills, billsData.payments);
  const upcomingBills = billViews
    .filter((b) => b.status === "overdue" || b.status === "due_soon" || b.status === "upcoming")
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 4);

  // Pengingat langganan: terlambat atau jatuh tempo dalam 7 hari, termasuk yang jatuh di bulan depan.
  const reminders = billsData.upgraded ? needsAttention(billsData.bills.filter((b) => b.kind === "subscription"), indexPayments(billsData.payments), todayJakarta()) : [];
  // Satu baris per langganan (yang terbaru), yang paling dekat dengan hari ini di atas.
  const urgent = [...new Map(reminders.map((o) => [o.bill.id, o])).values()].sort((a, b) => Math.abs(a.daysLeft) - Math.abs(b.daysLeft));
  const cards = accounts.filter((a) => isCardKind(a.kind) && !a.archived_at);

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

  const net = thisMonth.income - thisMonth.expense;
  const subs = billsData.upgraded ? billsData.bills.filter((b) => b.kind === "subscription" && !b.paused_at) : [];
  const kinds = KIND_CHIPS.map((k) => ({ ...k, total: active.filter((a) => a.kind === k.kind).reduce((s, a) => s + (a.is_liability ? Math.max(0, -a.balance) : a.balance), 0) }))
    .filter((k) => active.some((a) => a.kind === k.kind));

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
      <h1 className="sr-only">Beranda, ringkasan {monthLabel(month)}</h1>
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        {/* Saldo: ubin utama dengan dua lapis kartu di belakangnya */}
        <section aria-labelledby="hero-title" className="relative mb-4">
          <div data-hue="pink" className="tile absolute inset-x-9 -bottom-4 h-24 !rounded-[2rem]" aria-hidden />
          <div data-hue="cyan" className="tile absolute inset-x-[18px] -bottom-2 h-24 !rounded-[2rem]" aria-hidden />
          <div data-hue="blue" className="tile flex min-h-[232px] flex-col justify-between rounded-[2.25rem] p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="hero-title" className="text-sm font-medium">Saldo tersedia</h2>
                <p className="num font-display mt-1 whitespace-nowrap text-[clamp(1.9rem,9.2vw,2.75rem)] font-semibold leading-none tracking-tight lg:text-[2.75rem]">{rupiah(available)}</p>
              </div>
              <Link href="/kartu" className="orb press size-11 shrink-0" aria-label="Lihat kartu dan rekening"><ArrowUpRight size={20} aria-hidden /></Link>
            </div>
            <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5 text-xs font-semibold">
              {net >= 0 ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownLeft size={14} aria-hidden />}
              <span><span className="num">{net >= 0 ? "+" : "−"}{rupiah(Math.abs(net))}</span> bulan ini</span>
            </p>
            <dl className="mt-5 grid grid-cols-[auto_auto_1fr] gap-x-6 border-t border-white/25 pt-3">
              <div><dt className="text-xs">Tabungan</dt><dd className="num text-[15px] font-semibold">{rupiah(savings)}</dd></div>
              <div><dt className="text-xs">Utang</dt><dd className="num text-[15px] font-semibold">{rupiah(debt)}</dd></div>
            </dl>
          </div>
        </section>

        <div className="flex flex-col justify-between gap-4">
          <QuickActions scanEnabled={Boolean(process.env.GEMINI_API_KEY)} />
          {/* Saldo per jenis akun */}
          {kinds.length > 0 && (
            <ul aria-label="Saldo per jenis akun" className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 min-[428px]:-mx-5 min-[428px]:px-5 sm:mx-0 sm:px-0">
              {kinds.map((k) => (
                <li key={k.kind} className="glass flex min-w-[148px] flex-1 flex-col gap-3 rounded-[1.5rem] p-3.5">
                  <span data-hue={k.hue} className="hue-fill grid size-9 place-items-center rounded-full" aria-hidden><k.icon size={18} /></span>
                  <span><span className="block text-xs text-ink-2">{k.label}</span><span className="num block whitespace-nowrap text-[15px] font-semibold">{rupiah(k.total)}</span></span>
                </li>
              ))}
            </ul>
          )}
          <p className="hidden text-sm text-on-canvas-2 lg:block">Kekayaan bersih <span className="num font-semibold text-on-canvas">{rupiah(netWorth)}</span></p>
        </div>
      </div>

      {!!notifRes.count && (
        <ListGroup>
          <li>
            <Link href="/otomatis" className="block hover:bg-ink/5">
              <RowContent icon={<BellTile />} title={`${notifRes.count} notifikasi perlu dicek`} subtitle="Belum dicatat, menunggu jawaban Anda" chevron />
            </Link>
          </li>
        </ListGroup>
      )}

      {/* Ubin per bagian */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        <Link href="/pemasukan" data-hue="green" className="tile tile-top press flex min-h-[168px] flex-col justify-between rounded-[2rem] p-4">
          <MiniBars values={chartData.map((d) => d.income)} label="Pemasukan 6 bulan terakhir" />
          <span><span className="block text-xs">Pemasukan</span><span className="num block whitespace-nowrap font-display text-[clamp(1rem,4.7vw,1.25rem)] font-semibold">{rupiah(thisMonth.income)}</span><span className="block text-xs">bulan ini</span></span>
        </Link>
        <Link href="/pengeluaran" data-hue="red" className="tile tile-top press flex min-h-[168px] flex-col justify-between rounded-[2rem] p-4">
          <MiniBars values={chartData.map((d) => d.expense)} label="Pengeluaran 6 bulan terakhir" />
          <span><span className="block text-xs">Pengeluaran</span><span className="num block whitespace-nowrap font-display text-[clamp(1rem,4.7vw,1.25rem)] font-semibold">{rupiah(thisMonth.expense)}</span><span className="block text-xs">{expenseDelta === null ? "bulan ini" : `${expenseDelta > 0 ? "naik" : "turun"} ${Math.abs(Math.round(expenseDelta))}% dari ${monthShort(prevMonth)}`}</span></span>
        </Link>

        <Card tile="bottom" data-hue="cyan" className="col-span-2 !p-5" aria-labelledby="budget-title">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="budget-title" className="text-sm font-medium">Sisa anggaran bulan ini</h2>
              {budgetTotal > 0 && <p className="num font-display whitespace-nowrap text-[1.75rem] font-semibold leading-tight">{rupiah(remainingBudget)}</p>}
            </div>
            <Link href="/anggaran" className="orb press size-11 shrink-0" aria-label="Buka anggaran"><ArrowUpRight size={20} aria-hidden /></Link>
          </div>
          {budgetTotal > 0 ? (
            <>
              <div className="my-3"><Progress value={budgetUsedPct} tone="brand" label="Pemakaian anggaran bulan ini" /></div>
              <p className="flex flex-wrap items-center gap-2 text-xs"><Badge tone={bStatus.tone}>{bStatus.label}</Badge><span className="num rounded-full bg-black/35 px-2 py-0.5">{Math.round(budgetUsedPct)}% dari {rupiah(budgetTotal)}</span></p>
              {alerts.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Peringatan anggaran">
                  {alerts.slice(0, 4).map((a) => (
                    <li key={a.name} className="flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-xs font-medium"><AlertTriangle size={13} aria-hidden />{a.name} <span className="num font-semibold">{Math.round((a.spent / a.budget) * 100)}%</span></li>
                  ))}
                </ul>
              )}
            </>
          ) : <p className="mt-2 max-w-64 text-sm">Belum diatur. Tentukan batas per kategori agar diingatkan di 80%, 90%, dan 100%.</p>}
        </Card>

        {subs.length > 0 && (
          <Card tile="bottom" data-hue="pink" className="col-span-2 !p-5" aria-labelledby="subs-title">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="subs-title" className="text-sm font-medium">Langganan per bulan</h2>
                <p className="num font-display whitespace-nowrap text-[1.75rem] font-semibold leading-tight">{rupiah(subs.reduce((t, b) => t + monthlyCost(b), 0))}</p>
              </div>
              <Link href="/langganan" className="orb press size-11 shrink-0" aria-label="Buka langganan"><ArrowUpRight size={20} aria-hidden /></Link>
            </div>
            <div className="mt-6 flex items-end justify-between gap-3">
              <span className="flex -space-x-2.5" aria-hidden>{subs.slice(0, 4).map((b, i) => <BrandLogo key={b.id} brand={brands.find((x) => x.slug === b.brand)} name={b.name} size={42} className={i % 2 ? "rotate-6" : "-rotate-6"} />)}</span>
              {session.role === "admin" && <Link href="/langganan?tinjau=1" className="press inline-flex min-h-11 shrink-0 items-center rounded-full bg-[#fff] px-4 text-sm font-semibold text-[#121216]">Tinjau semua</Link>}
            </div>
          </Card>
        )}

        <Card tile data-hue="violet" className={clsx("col-span-2 flex flex-col justify-between gap-4 !p-5", subs.length === 0 && "lg:col-span-4")} aria-labelledby="daily-title">
          <DotChart values={Array.from({ length: daysInMonth(month) }, (_, i) => (i + 1 <= todayDay ? dailyCur[i + 1] : null))} label={`Pengeluaran per hari di ${monthLabel(month)}. Tertinggi ${rupiah(Math.max(...dailyCur))}.`} />
          <div className="flex items-end justify-between gap-3">
            <div><h2 id="daily-title" className="text-sm font-medium">Pengeluaran per hari</h2><p className="num font-display text-[1.75rem] font-semibold leading-tight">{rupiah(thisMonth.expense / todayDay)}</p></div>
            <p className="pb-1 text-xs">rata-rata, tgl 1 sampai {todayDay}</p>
          </div>
        </Card>
      </div>

      {urgent.length > 0 && (
        <Card aria-labelledby="rem-title" className="!py-3">
          <h2 id="rem-title" className="font-display text-base font-bold">Langganan perlu dibayar</h2>
          <ul className="-mx-1 divide-y divide-ink/10">
            {urgent.slice(0, 3).map((o) => (
              <li key={`${o.bill.id}:${o.period}`}>
                <Link href={`/langganan?tanggal=${o.date}`} className="flex min-h-[56px] items-center gap-3 rounded-xl px-1 py-2 hover:bg-brand-soft">
                  <BrandLogo brand={brands.find((b) => b.slug === o.bill.brand)} name={o.bill.name} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{o.bill.name}</span>
                    <span className="block truncate text-xs text-ink-2"><span className={o.daysLeft < 0 ? "font-semibold text-neg" : o.daysLeft <= 3 ? "font-semibold text-warn" : ""}>{countdown(o.daysLeft)}</span>{o.bill.pay_from_account_id && `, dari ${accounts.find((a) => a.id === o.bill.pay_from_account_id)?.name}`}</span>
                  </span>
                  <span className="num text-sm font-semibold">{rupiah(o.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {urgent.length > 3 && <Link href="/langganan" className="flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">Lihat {urgent.length - 3} lainnya</Link>}
        </Card>
      )}

      {cards.length > 0 && (
        <section aria-labelledby="cards-title">
          <div className="mb-2 flex min-h-11 items-center justify-between">
            <h2 id="cards-title" className="font-display text-base font-bold">Kartu & rekening</h2>
            <Link href="/kartu" className="flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline">Kelola <ChevronRight size={16} aria-hidden /></Link>
          </div>
          <CardCarousel accounts={cards} brands={brands} owners={Object.fromEntries(members.map((m) => [m.user_id, m.display_name]))} showBalance />
        </section>
      )}

      {/* Arus kas bulan ini */}
      <Card aria-labelledby="cf-title">
        <CardHeader id="cf-title" title="Arus kas" subtitle={`${monthLabel(month)} · akumulasi harian, transfer tidak dihitung`} />
        {thisMonth.income || thisMonth.expense ? <CashFlowChart data={cashFlow} /> : <EmptyState title="Belum ada transaksi bulan ini" body="Grafik muncul setelah pemasukan atau pengeluaran pertama dicatat." />}
      </Card>

      {doneCount < steps.length && (
        <Card aria-labelledby="setup-title" className="border-brand/20">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 id="setup-title" className="font-display text-base font-bold">Siapkan keuangan keluarga</h2>
              <p className="text-sm text-ink-2">{doneCount} dari {steps.length} langkah selesai</p>
            </div>
            <div className="w-28"><Progress value={(doneCount / steps.length) * 100} tone="brand" ticks={18} label="Kemajuan persiapan" /></div>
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

        {/* Pemasukan vs pengeluaran */}
        <Card aria-labelledby="ie-title">
          <CardHeader
            id="ie-title"
            title="Pemasukan vs pengeluaran"
            subtitle="6 bulan terakhir · transfer antar akun tidak dihitung"
          />
          <IncomeExpenseChart data={chartData} />
        </Card>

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

      <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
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
                    <Link href={DEBT_KINDS.includes(b.kind) ? "/utang" : b.kind === "subscription" && billsData.upgraded ? "/langganan" : "/tagihan"} className="flex min-h-[56px] items-center gap-3 rounded-xl px-1 py-2 hover:bg-brand-soft">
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
                <span data-hue={KIND_CHIPS.find((k) => k.kind === a.kind)?.hue} className="hue-fill grid size-[32px] shrink-0 place-items-center rounded-[10px]" aria-hidden>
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
