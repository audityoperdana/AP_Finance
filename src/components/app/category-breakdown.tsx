import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/queries";
import { addMonths, currentMonthKey, monthStart, rupiah } from "@/lib/format";
import { categoryIcon, groupTone } from "@/lib/category-icons";

/** Per kategori bulan ini, dengan selisihnya dari bulan lalu. Ketuk untuk melihat transaksinya. */
export async function CategoryBreakdown({ type, hrefOf }: { type: "income" | "expense"; hrefOf: (categoryId: string) => string }) {
  const [supabase, categories] = await Promise.all([createClient(), getCategories()]);
  const month = currentMonthKey();
  const { data } = await supabase.from("monthly_category_totals").select("month, category_name, total").eq("type", type).in("month", [monthStart(month), monthStart(addMonths(month, -1))]);

  const map = new Map<string, { cur: number; prev: number }>();
  for (const r of data ?? []) {
    const e = map.get(r.category_name) ?? { cur: 0, prev: 0 };
    e[String(r.month).startsWith(month) ? "cur" : "prev"] += Number(r.total);
    map.set(r.category_name, e);
  }
  const rows = [...map.entries()].sort((a, b) => b[1].cur - a[1].cur || b[1].prev - a[1].prev);
  const top = Math.max(1, ...rows.map(([, v]) => v.cur));
  if (!rows.length) return <p className="py-3 text-sm text-ink-2">Belum ada {type === "expense" ? "pengeluaran" : "pemasukan"} bulan ini.</p>;

  return (
    <ul className="-mx-1">
      {rows.map(([name, v]) => {
        const c = categories.find((x) => x.name === name && x.kind === type);
        const Icon = categoryIcon(name, c?.group_name ?? "");
        const tone = groupTone(c?.group_name);
        const diff = v.cur - v.prev;
        const body = (
          <>
            <span className="grid size-9 shrink-0 place-items-center rounded-[9px]" style={{ background: tone.bg, color: tone.fg }} aria-hidden><Icon size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3"><span className="truncate text-sm font-medium text-ink">{name}</span><span className="num shrink-0 text-sm font-semibold text-ink">{rupiah(v.cur)}</span></span>
              <span className="mt-1.5 flex items-center gap-3">
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10" aria-hidden><span className="block h-full rounded-full" style={{ width: `${(v.cur / top) * 100}%`, background: tone.bg }} /></span>
                <span className="num shrink-0 text-xs text-ink-2">{diff === 0 ? "sama dengan bulan lalu" : `${diff > 0 ? "naik" : "turun"} ${rupiah(Math.abs(diff))}`}</span>
              </span>
            </span>
          </>
        );
        const cls = "flex min-h-[58px] items-center gap-3 rounded-[12px] px-1 py-2";
        return <li key={name}>{c ? <Link href={hrefOf(c.id)} className={`${cls} hover:bg-ink/5`}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
      })}
    </ul>
  );
}
