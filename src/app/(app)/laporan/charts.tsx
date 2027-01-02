import { createClient } from "@/lib/supabase/server";
import { getAccounts } from "@/lib/queries";
import { addMonths, currentMonthKey, daysInMonth, monthLabel, monthShort, monthStart, todayJakarta } from "@/lib/format";
import { CashFlowChart, CategoryDonut, IncomeExpenseChart, SavingsChart, SpendTrendChart } from "@/components/charts";
import { Card, CardHeader, EmptyState } from "@/components/ui";

/** Grafik bulan ini dan 6 bulan terakhir. */
export async function ReportCharts() {
  const [accounts, supabase] = await Promise.all([getAccounts(), createClient()]);
  const month = currentMonthKey();
  const prevMonth = addMonths(month, -1);
  const nextMonthStart = monthStart(addMonths(month, 1));
  const savingsIds = accounts.filter((a) => a.kind === "savings").map((a) => a.id);
  const [summaryRes, catRes, trendRes, savingsTxRes] = await Promise.all([
    supabase.from("monthly_summary").select("month, income, expense").gte("month", monthStart(addMonths(month, -5))).lt("month", nextMonthStart),
    supabase.from("monthly_category_totals").select("category_name, total").eq("month", monthStart(month)).eq("type", "expense").order("total", { ascending: false }),
    supabase.from("transactions").select("occurred_on, amount, type").in("type", ["income", "expense"]).eq("status", "confirmed").gte("occurred_on", monthStart(prevMonth)).lt("occurred_on", nextMonthStart),
    savingsIds.length
      ? supabase.from("transactions").select("type, amount, occurred_on, account_id, to_account_id").eq("status", "confirmed").or(`account_id.in.(${savingsIds.join(",")}),to_account_id.in.(${savingsIds.join(",")})`)
      : Promise.resolve({ data: [] as { type: string; amount: number; occurred_on: string; account_id: string; to_account_id: string | null }[] }),
  ]);

  const summaries = new Map((summaryRes.data ?? []).map((r) => [String(r.month).slice(0, 7), { income: Number(r.income), expense: Number(r.expense) }]));
  const thisMonth = summaries.get(month) ?? { income: 0, expense: 0 };
  const chartData = Array.from({ length: 6 }, (_, i) => {
    const k = addMonths(month, i - 5);
    const s = summaries.get(k) ?? { income: 0, expense: 0 };
    return { label: monthShort(k), ...s };
  });


  const catTotals = (catRes.data ?? []).map((c) => ({ name: c.category_name as string, value: Number(c.total) }));
  const donut = catTotals.length > 7 ? [...catTotals.slice(0, 6), { name: "Lainnya", value: catTotals.slice(6).reduce((s, c) => s + c.value, 0) }] : catTotals;


  const todayDay = Number(todayJakarta().slice(8, 10));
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


  return (
    <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <Card aria-labelledby="cf-title">
        <CardHeader id="cf-title" title="Arus kas" subtitle={`${monthLabel(month)}, akumulasi harian tanpa transfer`} />
        {thisMonth.income || thisMonth.expense ? <CashFlowChart data={cashFlow} /> : <EmptyState title="Belum ada transaksi bulan ini" />}
      </Card>
      <Card aria-labelledby="ie-title">
        <CardHeader id="ie-title" title="Pemasukan vs pengeluaran" subtitle="6 bulan terakhir, tanpa transfer" />
        <IncomeExpenseChart data={chartData} />
      </Card>
      <Card aria-labelledby="cat-title">
        <CardHeader id="cat-title" title="Pengeluaran per kategori" subtitle={monthLabel(month)} />
        {donut.length ? <CategoryDonut data={donut} /> : <EmptyState title="Belum ada pengeluaran bulan ini" />}
      </Card>
      <Card aria-labelledby="trend-title">
        <CardHeader id="trend-title" title="Tren pengeluaran" subtitle="Akumulasi harian, bulan ini dan bulan lalu" />
        <SpendTrendChart data={trend} currentLabel={monthLabel(month)} previousLabel={monthLabel(prevMonth)} />
      </Card>
      <Card aria-labelledby="sav-title" className="lg:col-span-2">
        <CardHeader id="sav-title" title="Pertumbuhan tabungan" subtitle="Saldo akun tabungan, akhir bulan" />
        {savingsIds.length ? <SavingsChart data={savingsSeries} /> : <EmptyState title="Belum ada akun tabungan" body="Tambahkan akun berjenis Tabungan di Pengaturan." />}
      </Card>
    </div>
  );
}
