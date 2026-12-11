"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { rupiah, rupiahShort } from "@/lib/format";

export const CATEGORY_COLORS = ["#1e3a8a", "#0f7b4a", "#b54708", "#7c3aed", "#0e7490", "#be185d", "#64748b"];

const axisProps = { tick: { fill: "#475569", fontSize: 12 }, tickLine: false, axisLine: false } as const;

function MoneyTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-md">
      {label && <p className="mb-1 font-semibold text-ink">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="num flex items-center gap-2 text-ink">
          <span className="inline-block size-2.5 rounded-full" style={{ background: p.color }} aria-hidden />
          {p.name}: <strong>{rupiah(p.value)}</strong>
        </p>
      ))}
    </div>
  );
}

function SrTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead><tr>{headers.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{typeof c === "number" ? rupiah(c) : c}</td>))}</tr>)}</tbody>
    </table>
  );
}

export function IncomeExpenseChart({ data }: { data: { label: string; income: number; expense: number }[] }) {
  return (
    <figure>
      <div className="h-64" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4} margin={{ left: -8, right: 4, top: 8 }}>
            <CartesianGrid vertical={false} stroke="#e3e7ee" />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip />} cursor={{ fill: "#f1f4f9" }} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 13, color: "#0f1b33" }} />
            <Bar dataKey="income" name="Pemasukan" fill="#0f7b4a" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar dataKey="expense" name="Pengeluaran" fill="#b42318" radius={[6, 6, 0, 0]} maxBarSize={28} />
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
            <CartesianGrid vertical={false} stroke="#e3e7ee" />
            <XAxis dataKey="day" {...axisProps} interval="preserveStartEnd" />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip />} labelFormatter={(d) => `Tanggal ${d}`} />
            <Legend iconType="plainline" wrapperStyle={{ fontSize: 13 }} />
            <Line type="monotone" dataKey="previous" name={previousLabel} stroke="#94a3b8" strokeDasharray="5 4" strokeWidth={2} dot={false} connectNulls />
            <Line type="monotone" dataKey="current" name={currentLabel} stroke="#1e3a8a" strokeWidth={2.5} dot={false} connectNulls={false} />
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
            <p className="num font-display text-sm font-extrabold">{rupiahShort(total)}</p>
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
                <stop offset="0%" stopColor="#0f7b4a" stopOpacity={0.25} />
                <stop offset="100%" stopColor="#0f7b4a" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e3e7ee" />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis tickFormatter={rupiahShort} width={56} {...axisProps} />
            <Tooltip content={<MoneyTooltip />} />
            <Area type="monotone" dataKey="value" name="Saldo tabungan" stroke="#0f7b4a" strokeWidth={2.5} fill="url(#sav)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Saldo tabungan akhir bulan" headers={["Bulan", "Saldo"]} rows={data.map((d) => [d.label, d.value])} />
    </figure>
  );
}
