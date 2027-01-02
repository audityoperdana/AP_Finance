"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { rupiah, rupiahShort } from "@/lib/format";

export const CATEGORY_COLORS = [1, 2, 3, 4, 5, 6, 7].map((i) => `var(--chart-${i})`);

/** Teks keterangan memakai warna tulisan; warnanya sudah dibawa tandanya. */
const legendText = (name: unknown) => <span className="text-ink">{String(name)}</span>;

const axisProps = { tick: { fill: "var(--color-ink-2)", fontSize: 12 }, tickLine: false, axisLine: false } as const;

function MoneyTooltip({ active, payload, label, labelPrefix = "" }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string | number; labelPrefix?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[13px] bg-[#1d1d22] px-3 py-2 text-sm text-white shadow-lg ring-1 ring-white/15">
      {label !== undefined && label !== "" && <p className="mb-1 font-semibold">{labelPrefix}{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="num flex items-center gap-2">
          <span className="inline-block size-2.5 rounded-full ring-2 ring-white" style={{ background: p.color }} aria-hidden />
          {p.name}: <strong>{rupiah(p.value)}</strong>
        </p>
      ))}
    </div>
  );
}

function SrTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <div className="sr-only"><table>
      <caption>{caption}</caption>
      <thead><tr>{headers.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{typeof c === "number" ? rupiah(c) : c}</td>))}</tr>)}</tbody>
    </table></div>
  );
}

export function IncomeExpenseChart({ data }: { data: { label: string; income: number; expense: number }[] }) {
  return (
    <figure>
      <div className="h-64" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4} margin={{ left: -8, right: 4, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip />} cursor={{ fill: "var(--color-brand-soft)" }} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} formatter={legendText} />
            <Bar dataKey="income" name="Pemasukan" fill="var(--chart-pos)" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar dataKey="expense" name="Pengeluaran" fill="var(--chart-neg)" radius={[6, 6, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Pemasukan dan pengeluaran per bulan" headers={["Bulan", "Pemasukan", "Pengeluaran"]} rows={data.map((d) => [d.label, d.income, d.expense])} />
    </figure>
  );
}

export function SpendTrendChart({ data, currentLabel, previousLabel }: { data: { day: number; current: number | null; previous: number | null }[]; currentLabel: string; previousLabel: string }) {
  return (
    <figure>
      <div className="h-56" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ left: -8, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="day" {...axisProps} interval="preserveStartEnd" />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip labelPrefix="Tanggal " />} />
            <Legend iconType="plainline" wrapperStyle={{ fontSize: 13 }} formatter={legendText} />
            <Line type="monotone" dataKey="previous" name={previousLabel} stroke="var(--chart-muted)" strokeDasharray="5 4" strokeWidth={2} dot={false} connectNulls />
            <Line type="monotone" dataKey="current" name={currentLabel} stroke="var(--chart-1)" strokeWidth={2.5} dot={false} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Pengeluaran kumulatif harian" headers={["Tanggal", currentLabel, previousLabel]} rows={data.filter((d) => d.day % 5 === 0 || d.day === 1).map((d) => [String(d.day), d.current ?? 0, d.previous ?? 0])} />
    </figure>
  );
}

export function CategoryDonut({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
      <div className="relative mx-auto size-44" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none">
              {data.map((_, i) => <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />)}
            </Pie>
            <Tooltip content={<MoneyTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xs text-ink-2">Total</p>
            <p className="num font-display text-sm font-bold">{rupiahShort(total)}</p>
          </div>
        </div>
      </div>
      <ul className="space-y-2" aria-label="Rincian pengeluaran per kategori">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2 text-sm">
            <span className="inline-block size-3 shrink-0 rounded-sm" style={{ background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="num font-semibold">{rupiah(d.value)}</span>
            <span className="num w-11 text-right text-ink-2">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SavingsChart({ data }: { data: { label: string; value: number }[] }) {
  return (
    <figure>
      <div className="h-48" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ left: -8, right: 8, top: 8 }}>
            <defs>
              <linearGradient id="sav" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-pos)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--chart-pos)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip />} />
            <Area type="monotone" dataKey="value" name="Saldo tabungan" stroke="var(--chart-pos)" strokeWidth={2.5} fill="url(#sav)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Saldo tabungan akhir bulan" headers={["Bulan", "Saldo"]} rows={data.map((d) => [d.label, d.value])} />
    </figure>
  );
}

/** Arus kas bersih kumulatif harian bulan ini (pemasukan - pengeluaran) */
export function CashFlowChart({ data }: { data: { day: number; net: number | null }[] }) {
  return (
    <figure>
      <div className="h-44" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ left: -8, right: 8, top: 8 }}>
            <defs>
              <linearGradient id="cf" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="day" interval="preserveStartEnd" minTickGap={18} {...axisProps} />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip labelPrefix="Tanggal " />} cursor={{ stroke: "var(--chart-1)", strokeDasharray: "4 4" }} />
            <Area type="monotone" dataKey="net" name="Arus kas bersih" stroke="var(--chart-1)" strokeWidth={2.5} fill="url(#cf)" connectNulls={false} dot={false} activeDot={{ r: 5, fill: "var(--chart-1)", stroke: "#fff", strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Arus kas bersih kumulatif per tanggal" headers={["Tanggal", "Arus kas"]} rows={data.filter((d) => d.net !== null).map((d) => [String(d.day), d.net as number])} />
    </figure>
  );
}

/** Pengeluaran langganan: batang penuh = sudah dibayar, batang bergaris = belum dibayar. */
export function SubscriptionSpendChart({ data }: { data: { key: string; label: string; title: string; paid: number; planned: number }[] }) {
  return (
    <figure>
      <div className="h-52" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: -8, right: 4, top: 8 }}>
            <defs>
              <pattern id="planned" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="var(--chart-1)" fillOpacity={0.18} />
                <rect width="2" height="6" fill="var(--chart-1)" />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="label" interval={0} {...axisProps} tick={{ ...axisProps.tick, fontSize: 11 }} />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip />} labelFormatter={(_, p) => (p?.[0]?.payload as { title?: string } | undefined)?.title ?? ""} cursor={{ fill: "var(--color-brand-soft)" }} />
            <Bar dataKey="paid" name="Sudah dibayar" stackId="s" fill="var(--chart-1)" maxBarSize={24} radius={[4, 4, 0, 0]} />
            <Bar dataKey="planned" name="Belum dibayar" stackId="s" fill="url(#planned)" maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-1 flex justify-center gap-5 text-xs text-ink-2">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] bg-[var(--chart-1)]" />Sudah dibayar</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] [background:repeating-linear-gradient(45deg,var(--chart-1)_0_2px,transparent_2px_4px)]" />Belum dibayar</span>
      </figcaption>
      <SrTable caption="Pengeluaran langganan" headers={["Waktu", "Sudah dibayar", "Belum dibayar"]} rows={data.map((d) => [d.title, d.paid, d.planned])} />
    </figure>
  );
}
