import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getCategories } from "@/lib/queries";
import { addMonths, currentMonthKey, isValidMonthKey, monthLabel, monthStart, rupiah } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Progress, budgetStatus } from "@/components/ui";
import { BudgetEditor } from "./budget-editor";

export const metadata = { title: "Anggaran" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bulan?: string; ubah?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const month = isValidMonthKey(sp.bulan) ? sp.bulan : currentMonthKey();
  const prev = addMonths(month, -1);
  const supabase = await createClient();
  const categories = await getCategories();

  const [{ data: budget }, { data: progress }, { data: catTotals }, { data: summary }] = await Promise.all([
    supabase.from("budgets").select("id, total_amount").eq("month", monthStart(month)).maybeSingle(),
    supabase.from("budget_progress").select("category_id, category_name, group_name, budget, spent").eq("month", monthStart(month)),
    supabase.from("monthly_category_totals").select("month, category_id, total").eq("type", "expense").in("month", [monthStart(month), monthStart(prev)]),
    supabase.from("monthly_summary").select("month, expense").in("month", [monthStart(month), monthStart(prev)]),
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
      <Link href={`/anggaran?bulan=${prev}`} className="grid size-11 place-items-center rounded-xl border border-line bg-surface hover:bg-canvas" aria-label={`Bulan sebelumnya, ${monthLabel(prev)}`}><ChevronLeft size={18} aria-hidden /></Link>
      <span className="min-w-36 text-center font-semibold">{monthLabel(month)}</span>
      <Link href={`/anggaran?bulan=${addMonths(month, 1)}`} className="grid size-11 place-items-center rounded-xl border border-line bg-surface hover:bg-canvas" aria-label={`Bulan berikutnya, ${monthLabel(addMonths(month, 1))}`}><ChevronRight size={18} aria-hidden /></Link>
    </nav>
  );

  return (
    <>
      <PageHeader title="Anggaran Keluarga" description="Atur batas pengeluaran per kategori. Peringatan muncul di 80%, 90%, dan 100%." action={monthNav} />

      {total > 0 && (
        <div className="mb-5 grid gap-3 sm:grid-cols-4">
          <Card className="!p-4"><p className="text-xs text-ink-2">Anggaran</p><p className="num font-display text-lg font-bold">{rupiah(total)}</p></Card>
          <Card className="!p-4"><p className="text-xs text-ink-2">Terpakai</p><p className="num font-display text-lg font-bold">{rupiah(expenseThis)}</p></Card>
          <Card className="!p-4"><p className="text-xs text-ink-2">Sisa</p><p className={`num font-display text-lg font-bold ${total - expenseThis < 0 ? "text-neg" : "text-pos"}`}>{rupiah(total - expenseThis)}</p></Card>
          <Card className="!p-4">
            <p className="text-xs text-ink-2">vs {monthLabel(prev)}</p>
            <p className="num font-display text-lg font-bold">{rupiah(expensePrev)}</p>
          </Card>
          <div className="sm:col-span-4">
            <Progress value={pct} tone={st.tone} label="Pemakaian total anggaran" />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <Badge tone={st.tone}>{st.label}</Badge>
              <span className="text-ink-2">{Math.round(pct)}% terpakai</span>
              {unbudgeted > 0 && <span className="text-ink-2">· {rupiah(unbudgeted)} di kategori tanpa anggaran</span>}
            </div>
          </div>
        </div>
      )}

      {editing ? (
        <Card>
          <CardHeader title={budget ? "Ubah anggaran" : `Buat anggaran ${monthLabel(month)}`} subtitle="Kosongkan kategori yang tidak dianggarkan." action={budget ? <Link href={`/anggaran?bulan=${month}`} className="text-sm font-semibold text-brand hover:underline">Selesai</Link> : undefined} />
          <BudgetEditor month={monthStart(month)} prevMonth={monthStart(prev)} rows={editorRows} />
        </Card>
      ) : lines.length ? (
        <Card>
          <CardHeader title="Per kategori" action={isAdmin ? <Link href={`/anggaran?bulan=${month}&ubah=1`} className="text-sm font-semibold text-brand hover:underline">Ubah anggaran</Link> : undefined} />
          <ul className="divide-y divide-line">
            {lines.sort((a, b) => b.spent / (b.budget || 1) - a.spent / (a.budget || 1)).map((l) => {
              const p = l.budget > 0 ? (l.spent / l.budget) * 100 : 0;
              const s = budgetStatus(p);
              return (
                <li key={l.id} className="py-3">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      {p >= 80 && <AlertTriangle size={16} className={s.tone === "warn" ? "text-warn" : "text-neg"} aria-hidden />}
                      {l.name}
                    </span>
                    <span className="num text-sm"><strong>{rupiah(l.spent)}</strong> <span className="text-ink-2">/ {rupiah(l.budget)}</span></span>
                  </div>
                  <Progress value={p} tone={s.tone} label={`Anggaran ${l.name}`} />
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <Badge tone={s.tone}>{s.label} · {Math.round(p)}%</Badge>
                    <span className="num text-ink-2">
                      {l.budget - l.spent >= 0 ? `Sisa ${rupiah(l.budget - l.spent)}` : `Lebih ${rupiah(l.spent - l.budget)}`} · bln lalu {rupiah(spentPrev.get(l.id) ?? 0)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : (
        <EmptyState title="Belum ada anggaran untuk bulan ini" body={isAdmin ? undefined : "Minta Administrator keluarga untuk mengatur anggaran."} />
      )}
    </>
  );
}
