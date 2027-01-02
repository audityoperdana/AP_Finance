import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getCategories } from "@/lib/queries";
import { addMonths, currentMonthKey, isValidMonthKey, monthLabel, monthStart, rupiah } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader, Progress, budgetStatus } from "@/components/ui";
import { BudgetStart, BudgetView } from "./budget-view";
import { BudgetEditor } from "./budget-editor";

export const metadata = { title: "Anggaran" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bulan?: string; ubah?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const month = isValidMonthKey(sp.bulan) ? sp.bulan : currentMonthKey();
  const prev = addMonths(month, -1);
  const supabase = await createClient();
  const categories = await getCategories();

  const [{ data: budget }, { data: progress }, { data: catTotals }, { data: summary }, { data: prevBudget }] = await Promise.all([
    supabase.from("budgets").select("id, total_amount").eq("month", monthStart(month)).maybeSingle(),
    supabase.from("budget_progress").select("category_id, category_name, group_name, budget, spent").eq("month", monthStart(month)),
    supabase.from("monthly_category_totals").select("month, category_id, total").eq("type", "expense").in("month", [monthStart(month), monthStart(prev)]),
    supabase.from("monthly_summary").select("month, expense").in("month", [monthStart(month), monthStart(prev)]),
    supabase.from("budgets").select("id").eq("month", monthStart(prev)).maybeSingle(),
  ]);

  const spentThis = new Map<string, number>();
  const spentPrev = new Map<string, number>();
  for (const r of catTotals ?? []) (String(r.month).startsWith(month) ? spentThis : spentPrev).set(r.category_id, Number(r.total));
  const expenseThis = Number(summary?.find((s) => String(s.month).startsWith(month))?.expense ?? 0);
  const expensePrev = Number(summary?.find((s) => String(s.month).startsWith(prev))?.expense ?? 0);

  const lines = (progress ?? []).map((p) => ({ id: p.category_id as string, name: p.category_name as string, group: p.group_name as string, budget: Number(p.budget), spent: Number(p.spent) }));
  const total = Number(budget?.total_amount ?? 0);
  const pct = total > 0 ? (expenseThis / total) * 100 : 0;
  const st = budgetStatus(pct);
  const unbudgeted = [...spentThis.entries()].filter(([id]) => !lines.some((l) => l.id === id)).reduce((s, [, v]) => s + v, 0);

  const isAdmin = session.role === "admin";
  const editing = isAdmin && (sp.ubah === "1" || !budget);
  const expenseCats = categories.filter((c) => c.kind === "expense" && (!c.archived_at || lines.some((l) => l.id === c.id)));
  const editorRows = expenseCats.map((c) => ({ id: c.id, name: c.name, group: c.group_name, budget: lines.find((l) => l.id === c.id)?.budget ?? 0, prevSpent: spentPrev.get(c.id) ?? 0 }));

  const monthNav = (
    <nav aria-label="Pilih bulan" className="flex items-center gap-1">
      <Link href={`/anggaran?bulan=${prev}`} className="grid size-11 place-items-center glass-dark rounded-[10px] hover:bg-white/20" aria-label={`Bulan sebelumnya, ${monthLabel(prev)}`}><ChevronLeft size={18} aria-hidden /></Link>
      <span className="min-w-36 text-center font-semibold text-on-canvas">{monthLabel(month)}</span>
      <Link href={`/anggaran?bulan=${addMonths(month, 1)}`} className="grid size-11 place-items-center glass-dark rounded-[10px] hover:bg-white/20" aria-label={`Bulan berikutnya, ${monthLabel(addMonths(month, 1))}`}><ChevronRight size={18} aria-hidden /></Link>
    </nav>
  );

  const viewLines = lines.map((l) => ({ ...l, prevSpent: spentPrev.get(l.id) ?? 0 }));
  const editorKey = editorRows.map((r) => `${r.id}:${r.budget}`).join(",");

  return (
    <>
      <PageHeader title="Anggaran Keluarga" description="Peringatan muncul di 80%, 90%, dan 100%." action={monthNav} />

      <div className="mx-auto max-w-2xl space-y-6">
        {total > 0 && (
          <Card tile className="!p-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs text-ink-2">Sisa anggaran</p>
                <p className={`num font-display text-[28px] font-bold leading-tight ${total - expenseThis < 0 ? "text-neg" : "text-ink"}`}>{rupiah(total - expenseThis)}</p>
              </div>
              <Badge tone={st.tone}>{st.label}</Badge>
            </div>
            <div className="my-3"><Progress value={pct} tone={st.tone} label="Pemakaian total anggaran" /></div>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Anggaran", value: total },
                { label: "Terpakai", value: expenseThis },
                { label: `${monthLabel(prev).split(" ")[0]} lalu`, value: expensePrev },
              ].map((x) => (
                <div key={x.label} className="rounded-[14px] bg-ink/[0.05] px-2 py-2.5">
                  <dt className="truncate text-xs text-ink-2">{x.label}</dt>
                  <dd className="num truncate text-[13px] font-semibold text-ink sm:text-[15px]">{rupiah(x.value)}</dd>
                </div>
              ))}
            </dl>
            {unbudgeted > 0 && <p className="num mt-3 text-xs text-ink-2">{rupiah(unbudgeted)} dipakai di kategori tanpa anggaran.</p>}
          </Card>
        )}

        {editing && !budget && <BudgetStart month={monthStart(month)} prevMonth={monthStart(prev)} prevName={monthLabel(prev)} monthKey={month} hasPrev={!!prevBudget} />}

        {editing && (budget || sp.ubah === "1") ? (
          <>
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display text-lg font-semibold text-on-canvas">{budget ? "Atur batas per kategori" : "Buat dari awal"}</h2>
              {budget && <Link href={`/anggaran?bulan=${month}`} className="min-h-11 content-center rounded-[10px] px-3 text-[15px] font-semibold text-on-canvas hover:bg-white/10">Selesai</Link>}
            </div>
            <BudgetEditor key={editorKey} month={monthStart(month)} prevMonth={monthStart(prev)} prevName={monthLabel(prev)} rows={editorRows} />
          </>
        ) : !editing && (lines.length || (isAdmin && budget)) ? (
          <BudgetView lines={viewLines} month={monthStart(month)} monthKey={month} monthName={monthLabel(month)} isAdmin={isAdmin} />
        ) : !editing ? (
          <EmptyState title="Belum ada anggaran untuk bulan ini" body={isAdmin ? undefined : "Minta Administrator keluarga untuk mengatur anggaran."} />
        ) : null}
      </div>
    </>
  );
}
