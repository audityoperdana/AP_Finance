import { createClient } from "@/lib/supabase/server";
import { addMonths, currentMonthKey, monthLabel, monthStart, rupiah } from "@/lib/format";
import { Card, CardHeader } from "@/components/ui";

/** Perbandingan per kategori: bulan ini vs bulan lalu */
export async function CategoryBreakdown({ type }: { type: "income" | "expense" }) {
  const supabase = await createClient();
  const month = currentMonthKey();
  const prev = addMonths(month, -1);
  const { data } = await supabase
    .from("monthly_category_totals")
    .select("month, category_name, total")
    .eq("type", type)
    .in("month", [monthStart(month), monthStart(prev)]);

  const map = new Map<string, { cur: number; prev: number }>();
  for (const r of data ?? []) {
    const e = map.get(r.category_name) ?? { cur: 0, prev: 0 };
    if (String(r.month).startsWith(month)) e.cur += Number(r.total);
    else e.prev += Number(r.total);
    map.set(r.category_name, e);
  }
  const rows = [...map.entries()].sort((a, b) => b[1].cur - a[1].cur);
  const totalCur = rows.reduce((s, [, v]) => s + v.cur, 0);
  const totalPrev = rows.reduce((s, [, v]) => s + v.prev, 0);
  if (!rows.length) return null;

  const up = type === "expense" ? "text-neg" : "text-pos";
  const down = type === "expense" ? "text-pos" : "text-neg";

  return (
    <Card>
      <CardHeader title={`Per kategori · ${monthLabel(month)}`} subtitle={`Total ${rupiah(totalCur)} · bulan lalu ${rupiah(totalPrev)}`} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-ink-2">
              <th scope="col" className="py-2 font-semibold">Kategori</th>
              <th scope="col" className="py-2 text-right font-semibold">Bulan ini</th>
              <th scope="col" className="py-2 text-right font-semibold">Bulan lalu</th>
              <th scope="col" className="py-2 text-right font-semibold">Perubahan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, v]) => {
              const diff = v.cur - v.prev;
              return (
                <tr key={name} className="border-b border-line last:border-0">
                  <th scope="row" className="py-2 text-left font-medium">{name}</th>
                  <td className="num py-2 text-right font-semibold">{rupiah(v.cur)}</td>
                  <td className="num py-2 text-right text-ink-2">{rupiah(v.prev)}</td>
                  <td className={`num py-2 text-right font-semibold ${diff > 0 ? up : diff < 0 ? down : "text-ink-2"}`}>
                    {diff === 0 ? "—" : `${diff > 0 ? "▲" : "▼"} ${rupiah(Math.abs(diff))}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
