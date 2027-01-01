import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { rupiah } from "@/lib/format";

/** tile = ubin berwarna sesuai bagian (atau data-hue sendiri), untuk angka utama halaman. Cahayanya di kanan atas, atau di kanan bawah bila sudut itu kosong. */
export function Card({ className, children, tile = false, ...rest }: ComponentProps<"section"> & { tile?: boolean | "bottom"; "data-hue"?: string }) {
  return (
    <section className={clsx(tile === "bottom" ? "tile" : tile ? "tile tile-top" : "glass", "rounded-[var(--radius-card)] p-4 sm:p-5", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardHeader({ title, action, subtitle, id }: { title: string; action?: ReactNode; subtitle?: string; id?: string }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 id={id} className="font-display text-base font-bold text-ink">{title}</h2>
        {subtitle && <p className="text-sm text-ink-2">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-on-canvas sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-on-canvas-2">{description}</p>}
      </div>
      {action}
    </header>
  );
}

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
const btnBase = "press inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-60";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-brand text-white hover:bg-brand-hover",
  secondary: "glass-bar hover:brightness-105",
  ghost: "text-brand hover:bg-brand-soft",
  danger: "border border-neg/30 bg-neg-soft text-neg hover:brightness-95",
};

export function Button({ variant = "primary", className, ...rest }: ComponentProps<"button"> & { variant?: BtnVariant }) {
  return <button className={clsx(btnBase, btnVariants[variant], className)} {...rest} />;
}

export function ButtonLink({ variant = "primary", className, ...rest }: ComponentProps<typeof Link> & { variant?: BtnVariant }) {
  return <Link className={clsx(btnBase, btnVariants[variant], className)} {...rest} />;
}

export function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor: string; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-ink">
      {children}
      {hint && <span className="ml-1 font-normal text-ink-3">{hint}</span>}
    </label>
  );
}

const fieldCls = "field";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={clsx(fieldCls, className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={clsx(fieldCls, className)} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={clsx(fieldCls, className)} {...rest} />;
}

type Tone = "neutral" | "pos" | "neg" | "warn" | "brand";
const toneCls: Record<Tone, string> = {
  neutral: "bg-canvas text-ink-2 border-line",
  pos: "bg-pos-soft text-pos border-pos/20",
  neg: "bg-neg-soft text-neg border-neg/20",
  warn: "bg-warn-soft text-warn border-warn/20",
  brand: "bg-brand-soft text-brand border-brand/20",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={clsx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold", toneCls[tone], className)}>{children}</span>;
}

/** Progres sebagai deretan garis tegak. Statusnya selalu ditemani teks, tidak hanya warna. */
export function Progress({ value, tone, label, ticks = 48 }: { value: number; tone: Tone; label: string; ticks?: number }) {
  const lit = Math.round((Math.max(0, Math.min(100, value)) / 100) * ticks);
  const bar: Record<Tone, string> = { neutral: "bg-ink-3", pos: "bg-pos", neg: "bg-neg", warn: "bg-warn", brand: "bg-ink" };
  return (
    <div role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="flex h-6 w-full items-stretch justify-between">
      {Array.from({ length: ticks }, (_, i) => <span key={i} className={clsx("w-[3px] rounded-full", i < lit ? bar[tone] : "bg-ink/20")} />)}
    </div>
  );
}

export function Amount({ value, sign, className }: { value: number; sign?: "income" | "expense" | "transfer"; className?: string }) {
  const color = sign === "income" ? "text-pos" : sign === "expense" ? "text-neg" : "text-ink";
  const prefix = sign === "income" ? "+" : sign === "expense" ? "−" : "";
  return <span className={clsx("num font-semibold", color, className)}>{prefix}{rupiah(Math.abs(value))}</span>;
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[20px] border border-dashed border-ink/25 bg-white/40 px-5 py-8 text-center text-ink">
      <p className="font-display font-bold text-ink">{title}</p>
      {body && <p className="mt-1 max-w-md text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "brand", title, children }: { tone?: Tone; title?: string; children?: ReactNode }) {
  return (
    <div role={tone === "neg" ? "alert" : "status"} className={clsx("rounded-xl border px-3 py-2.5 text-sm", toneCls[tone])}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={clsx(title && "mt-0.5", "text-ink")}>{children}</div>}
    </div>
  );
}

/** Status anggaran: 80% waspada, 90% hampir habis, 100% terlampaui */
export function budgetStatus(pct: number): { tone: Tone; label: string } {
  if (pct >= 100) return { tone: "neg", label: "Melebihi anggaran" };
  if (pct >= 90) return { tone: "neg", label: "Hampir habis (≥90%)" };
  if (pct >= 80) return { tone: "warn", label: "Waspada (≥80%)" };
  return { tone: "pos", label: "Aman" };
}
