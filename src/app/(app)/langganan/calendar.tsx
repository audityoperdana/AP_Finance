"use client";

import { useRef } from "react";
import clsx from "clsx";
import { AlertTriangle, Bell, Check, ChevronLeft, ChevronRight, Clock, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Card } from "@/components/ui";
import type { Brand } from "@/lib/brands";
import { addMonths, daysInMonth, monthLabel } from "@/lib/format";
import type { Occurrence, OccurrenceStatus } from "@/lib/subscriptions";

/** Status selalu punya ikon dan kata, bukan warna saja. */
export const STATUS: Record<OccurrenceStatus, { label: string; icon: LucideIcon; dot: string; text: string }> = {
  upcoming: { label: "Akan datang", icon: Clock, dot: "#1d4ed8", text: "text-ink-2" },
  today: { label: "Jatuh tempo hari ini", icon: Bell, dot: "#9a4a00", text: "text-warn font-semibold" },
  paid: { label: "Lunas", icon: Check, dot: "#14663a", text: "text-pos font-semibold" },
  overdue: { label: "Terlambat", icon: AlertTriangle, dot: "#b42318", text: "text-neg font-semibold" },
};
const URGENCY: OccurrenceStatus[] = ["overdue", "today", "upcoming", "paid"];

export function StatusDot({ status, size = 18 }: { status: OccurrenceStatus; size?: number }) {
  const s = STATUS[status];
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: s.dot }}><s.icon size={size * 0.62} strokeWidth={3} /></span>;
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function Calendar({ month, selected, today, occurrences, brands, onMonth, onSelect }: { month: string; selected: string; today: string; occurrences: Occurrence[]; brands: Brand[]; onMonth: (m: string) => void; onSelect: (date: string) => void }) {
  const grid = useRef<HTMLDivElement>(null);
  const total = daysInMonth(month);
  const lead = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7; // Senin = 0
  const dateOf = (d: number) => `${month}-${String(d).padStart(2, "0")}`;
  const focusable = selected.startsWith(month) ? selected : dateOf(1);

  const move = (e: React.KeyboardEvent, day: number) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = Math.max(1, Math.min(total, day + step));
    onSelect(dateOf(next));
    grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
  };

  return (
    <Card aria-label="Kalender langganan" className="!px-3 sm:!px-5">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Bulan sebelumnya" onClick={() => onMonth(addMonths(month, -1))} className="grid size-11 place-items-center rounded-full text-brand hover:bg-brand-soft"><ChevronLeft size={22} aria-hidden /></button>
        <div className="text-center">
          <h2 className="font-display text-[17px] font-bold" aria-live="polite">{monthLabel(month)}</h2>
          {month !== today.slice(0, 7) && <button type="button" onClick={() => { onMonth(today.slice(0, 7)); onSelect(today); }} className="min-h-6 px-2 text-xs font-semibold text-brand underline underline-offset-2">Ke hari ini</button>}
        </div>
        <button type="button" aria-label="Bulan berikutnya" onClick={() => onMonth(addMonths(month, 1))} className="grid size-11 place-items-center rounded-full text-brand hover:bg-brand-soft"><ChevronRight size={22} aria-hidden /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs font-medium text-ink-2" aria-hidden>{WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
      <div ref={grid} className="grid grid-cols-7 gap-0.5">
        {Array.from({ length: total }, (_, i) => {
          const day = i + 1, date = dateOf(day);
          const list = occurrences.filter((o) => o.date === date);
          const worst = URGENCY.find((s) => list.some((o) => o.status === s));
          const on = date === selected;
          return (
            <button
              key={date} type="button" data-day={day} tabIndex={date === focusable ? 0 : -1} aria-pressed={on} aria-current={date === today ? "date" : undefined}
              aria-label={`${day} ${monthLabel(month)}${list.length ? `, ${list.map((o) => `${o.bill.name}: ${STATUS[o.status].label}`).join(", ")}` : ", tidak ada tagihan"}`}
              onClick={() => onSelect(date)} onKeyDown={(e) => move(e, day)}
              style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
              className={clsx("relative flex h-[62px] flex-col items-center gap-0.5 rounded-xl pt-1 transition-colors", on ? "bg-brand-soft ring-2 ring-inset ring-brand" : "hover:bg-ink/5")}
            >
              <span className={clsx("num grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs", date === today ? "bg-brand font-bold text-white" : "text-ink")}>{day}</span>
              {worst && (
                <span className="relative">
                  <BrandLogo brand={brands.find((b) => b.slug === list[0].bill.brand)} name={list[0].bill.name} size={28} />
                  <span className="absolute -bottom-1.5 -right-2 rounded-full ring-2 ring-white"><StatusDot status={worst} size={15} /></span>
                  {list.length > 1 && <span className="num absolute -left-2.5 -top-1.5 rounded-full bg-[#16305a] px-1 text-[10px] font-bold leading-4 text-white ring-1 ring-white">{list.length}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-ink-2" aria-label="Keterangan tanda">
        {(["upcoming", "today", "paid", "overdue"] as const).map((s) => <li key={s} className="flex items-center gap-1.5"><StatusDot status={s} size={15} />{s === "today" ? "Hari ini" : STATUS[s].label}</li>)}
      </ul>
    </Card>
  );
}
