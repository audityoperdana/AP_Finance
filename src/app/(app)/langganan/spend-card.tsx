"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { SubscriptionSpendChart } from "@/components/charts";
import { Segmented } from "@/components/ios";
import { Card } from "@/components/ui";
import type { Bill } from "@/lib/bills";
import type { Brand } from "@/lib/brands";
import { monthLabel, monthShort, rupiah } from "@/lib/format";
import { spendByMonth, spendByYear, yearlyCost, type PaymentIndex } from "@/lib/subscriptions";

export function SpendCard({ bills, paid, brands, today }: { bills: Bill[]; paid: PaymentIndex; brands: Brand[]; today: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [mode, setMode] = useState<"month" | "year">("month");
  const [year, setYear] = useState(thisYear);
  const firstYear = useMemo(() => Math.min(thisYear, ...[...paid.keys()].map((k) => Number(k.split(":")[1].slice(0, 4))), ...bills.map((b) => Number(b.start_month.slice(0, 4)))), [bills, paid, thisYear]);
  const data = useMemo(() => {
    if (mode === "month") return spendByMonth(bills, paid, year, today).map((p) => ({ ...p, label: monthShort(p.key), title: monthLabel(p.key) }));
    const years = Array.from({ length: thisYear + 1 - firstYear + 1 }, (_, i) => firstYear + i).slice(-6);
    return spendByYear(bills, paid, years, today).map((p) => ({ ...p, label: p.key, title: `Tahun ${p.key}` }));
  }, [mode, bills, paid, year, today, thisYear, firstYear]);
  const sum = (k: "paid" | "planned") => data.reduce((s, d) => s + d[k], 0);

  const costs = bills.filter((b) => !b.paused_at).map((b) => ({ b, cost: yearlyCost(b) })).sort((x, y) => y.cost - x.cost);
  const total = costs.reduce((s, c) => s + c.cost, 0);

  return (
    <Card aria-labelledby="spend-title">
      <h2 id="spend-title" className="mb-3 font-display text-base font-bold">Pengeluaran langganan</h2>
      <Segmented label="Rentang grafik" value={mode} onChange={setMode} options={[{ value: "month", label: "Per bulan" }, { value: "year", label: "Per tahun" }]} />
      {mode === "month" && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" aria-label="Tahun sebelumnya" disabled={year <= firstYear} onClick={() => setYear(year - 1)} className="grid size-11 place-items-center rounded-full text-brand hover:bg-brand-soft disabled:opacity-35"><ChevronLeft size={20} aria-hidden /></button>
          <div className="text-center">
            <p className="text-xs text-ink-2">Total {year}</p>
            <p className="num font-display text-xl font-bold leading-tight">{rupiah(sum("paid") + sum("planned"))}</p>
            <p className="num text-xs text-ink-2">{rupiah(sum("paid"))} sudah dibayar</p>
          </div>
          <button type="button" aria-label="Tahun berikutnya" disabled={year > thisYear} onClick={() => setYear(year + 1)} className="grid size-11 place-items-center rounded-full text-brand hover:bg-brand-soft disabled:opacity-35"><ChevronRight size={20} aria-hidden /></button>
        </div>
      )}
      <div className="mt-3"><SubscriptionSpendChart data={data} /></div>

      {costs.length > 0 && (
        <section className="mt-5" aria-labelledby="cost-title">
          <h3 id="cost-title" className="text-sm font-semibold">Biaya setahun per langganan</h3>
          <ul className="mt-2 space-y-3">
            {costs.slice(0, 8).map(({ b, cost }) => (
              <li key={b.id} className="flex items-center gap-3">
                <BrandLogo brand={brands.find((x) => x.slug === b.brand)} name={b.name} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-3 text-sm"><span className="truncate">{b.name}</span><span className="num font-semibold">{rupiah(cost)}</span></span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden><span className="block h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${(cost / costs[0].cost) * 100}%` }} /></span>
                </span>
              </li>
            ))}
          </ul>
          <p className="num mt-3 text-sm text-ink-2">Semua langganan aktif: <strong className="text-ink">{rupiah(total)}</strong> setahun</p>
        </section>
      )}
    </Card>
  );
}
