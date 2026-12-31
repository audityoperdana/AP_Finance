"use client";

/**
 * Komponen bergaya iOS: daftar berkelompok (inset grouped), baris geser
 * (swipe kiri untuk Ubah/Hapus), lembar bawah (sheet), lembar konfirmasi,
 * dan kontrol segmen.
 *
 * Aksesibilitas: tombol aksi tetap ada di DOM. Saat difokus lewat keyboard,
 * baris otomatis terbuka. Di perangkat dengan mouse, ada tombol "…" sebagai
 * pengganti gestur geser.
 */

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { ChevronRight, MoreHorizontal, X, type LucideIcon } from "lucide-react";

/* ------------------------------------------------------------ Daftar */

/** Judul bagian di atas kelompok, ditulis biasa (bukan huruf kapital semua). */
export function ListSection({ title, footer, children, onNavy = false, className }: { title?: string; footer?: ReactNode; children: ReactNode; onNavy?: boolean; className?: string }) {
  return (
    <section className={className}>
      {title && <h3 className={clsx("mb-1.5 px-4 text-[13px] font-medium", onNavy ? "text-white/90" : "text-ink-2")}>{title}</h3>}
      {children}
      {footer && <p className={clsx("mt-1.5 px-4 text-xs leading-relaxed", onNavy ? "text-white/85" : "text-ink-2")}>{footer}</p>}
    </section>
  );
}

/** Wadah daftar: satu sudut membulat, garis pemisah tipis menjorok seperti iOS. */
export function ListGroup({ children, className, glass = true }: { children: ReactNode; className?: string; glass?: boolean }) {
  return (
    <ul className={clsx("overflow-hidden rounded-[24px]", glass ? "glass" : "bg-white/70 ring-1 ring-ink/10", "[&>li+li]:before:absolute [&>li+li]:before:right-0 [&>li+li]:before:top-0 [&>li+li]:before:left-[60px] [&>li+li]:before:h-px [&>li+li]:before:bg-ink/10 [&>li]:relative", className)}>
      {children}
    </ul>
  );
}

/** Kotak ikon berwarna 30pt seperti di Pengaturan iOS. */
export function IconTile({ icon: Icon, fg, bg, className }: { icon: LucideIcon; fg: string; bg: string; className?: string }) {
  return (
    <span className={clsx("grid size-[30px] shrink-0 place-items-center rounded-[8px]", className)} style={{ background: bg, color: fg }} aria-hidden>
      <Icon size={17} strokeWidth={2.2} />
    </span>
  );
}

/** Isi satu baris: ikon, judul, keterangan, nilai di kanan, chevron opsional. */
export function RowContent({ icon, title, subtitle, value, chevron, muted }: { icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; value?: ReactNode; chevron?: boolean; muted?: boolean }) {
  return (
    <span className="flex min-h-[52px] w-full items-center gap-3.5 py-2 pl-4 pr-3 text-left">
      {icon}
      <span className="min-w-0 flex-1">
        <span className={clsx("block truncate text-[15px] font-medium", muted ? "text-ink-2 line-through" : "text-ink")}>{title}</span>
        {subtitle && <span className="block truncate text-xs text-ink-2">{subtitle}</span>}
      </span>
      {value !== undefined && <span className="num shrink-0 text-[15px] text-ink-2">{value}</span>}
      {chevron && <ChevronRight size={18} className="shrink-0 text-ink-2" aria-hidden />}
    </span>
  );
}

/* ------------------------------------------------------- Baris geser */

export interface SwipeAction {
  label: string;
  icon: LucideIcon;
  tone: "edit" | "archive" | "delete";
  onAction: () => void;
}

const ACTION_W = 76;
const TONE_BG: Record<SwipeAction["tone"], string> = {
  edit: "bg-[#475569]", // putih di atasnya 7.6:1
  archive: "bg-[#8a3b00]", // 7.9:1
  delete: "bg-[#b42318]", // 6.5:1
};
const OPEN_EVENT = "kk:swipe-open";

export function SwipeRow({ children, actions, label }: { children: ReactNode; actions: SwipeAction[]; label: string }) {
  const id = useId();
  const max = actions.length * ACTION_W;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; axis: "x" | "y" | null } | null>(null);
  const suppressClick = useRef(false);
  const rowRef = useRef<HTMLLIElement>(null);

  const open = useCallback(() => {
    setOffset(-max);
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
  }, [id, max]);
  const close = useCallback(() => setOffset(0), []);

  // Hanya satu baris terbuka pada satu waktu, seperti iOS.
  useEffect(() => {
    const onOther = (e: Event) => { if ((e as CustomEvent<string>).detail !== id) setOffset(0); };
    window.addEventListener(OPEN_EVENT, onOther);
    return () => window.removeEventListener(OPEN_EVENT, onOther);
  }, [id]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, base: offset, axis: null };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (s.axis === "x") {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }
    }
    if (s.axis !== "x") return;
    // Sedikit elastis setelah melewati lebar tombol
    let next = s.base + dx;
    if (next < -max) next = -max + (next + max) * 0.3;
    setOffset(Math.min(0, next));
  };
  const onPointerEnd = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.axis !== "x") return;
    setDragging(false);
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 0);
    if (offset < -max / 2) open();
    else close();
  };

  const isOpen = offset <= -max + 1;

  return (
    <li
      ref={rowRef}
      className="relative overflow-hidden"
      onBlur={(e) => { if (!rowRef.current?.contains(e.relatedTarget as Node)) close(); }}
      onKeyDown={(e) => { if (e.key === "Escape" && offset) close(); }}
    >
      <div className={clsx("absolute inset-y-0 right-0 flex justify-end overflow-hidden", !dragging && "transition-[width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]")} style={{ width: Math.max(0, -offset) }} role="group" aria-label={`Aksi untuk ${label}`}>
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            onFocus={open}
            onClick={() => { close(); a.onAction(); }}
            className={clsx("flex h-full shrink-0 last:grow flex-col items-center justify-center gap-1 text-xs font-semibold text-white", TONE_BG[a.tone])}
            style={{ width: ACTION_W }}
          >
            <a.icon size={20} aria-hidden />
            {a.label}
          </button>
        ))}
      </div>
      <div
        className={clsx("relative flex items-center", !dragging && "transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]")}
        style={{ transform: `translateX(${offset}px)`, touchAction: "pan-y" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          if (suppressClick.current || offset !== 0) {
            e.preventDefault();
            e.stopPropagation();
            if (!suppressClick.current) close();
          }
        }}
      >
        <div className="min-w-0 flex-1">{children}</div>
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={(e) => { e.stopPropagation(); if (isOpen) close(); else open(); }}
          className="mr-1 hidden size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-ink/5 [@media(hover:hover)_and_(pointer:fine)]:grid"
          title="Aksi"
        >
          <MoreHorizontal size={20} />
        </button>
      </div>
    </li>
  );
}

/* ------------------------------------------------------- Lembar bawah */

export function Sheet({ open, onClose, title, children, labelledBy }: { open: boolean; onClose: () => void; title: string; children: ReactNode; labelledBy?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy ?? titleId}
      onClose={(e) => open && e.target === e.currentTarget && onClose()} // abaikan "close" dari lembar anak dan dari lembar yang sudah diganti lembar lain
      onClick={(e) => e.target === ref.current && onClose()}
      className="sheet-glass mx-2 mb-2 mt-auto max-h-[90dvh] w-[calc(100%-1rem)] max-w-none overflow-y-auto rounded-[34px] p-0 backdrop:bg-[#06101f]/45 backdrop:backdrop-blur-[3px] sm:m-auto sm:max-w-md"
    >
      <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-ink/20 sm:hidden" aria-hidden />
      <div className="flex items-center justify-between px-5 pb-1 pt-2">
        <h2 id={titleId} className="font-display text-[17px] font-semibold">{title}</h2>
        <button type="button" onClick={onClose} className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-ink/5" aria-label="Tutup"><X size={20} aria-hidden /></button>
      </div>
      <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] sm:pb-6">{children}</div>
    </dialog>
  );
}

/** Lembar aksi konfirmasi gaya iOS: pesan, tombol merah, lalu Batal terpisah. */
export function ConfirmSheet({
  open, onClose, title, message, confirmLabel, onConfirm, pending, tone = "delete",
}: { open: boolean; onClose: () => void; title: string; message?: ReactNode; confirmLabel: string; onConfirm: () => void; pending?: boolean; tone?: "delete" | "archive" }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      onClose={(e) => open && e.target === e.currentTarget && onClose()} // abaikan "close" dari lembar anak dan dari lembar yang sudah diganti lembar lain
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop:bg-[#06101f]/45 backdrop:backdrop-blur-[3px] sm:m-auto sm:max-w-sm"
    >
      <div className="sheet-glass overflow-hidden rounded-[28px] text-center">
        <div className="px-5 py-4">
          <p id={titleId} className="text-[13px] font-semibold text-ink">{title}</p>
          {message && <div className="mt-1 text-[13px] text-ink-2">{message}</div>}
        </div>
        <button type="button" disabled={pending} onClick={onConfirm} className={clsx("min-h-[56px] w-full border-t border-ink/10 text-[17px] font-semibold disabled:opacity-60", tone === "delete" ? "text-danger" : "text-warn")}>
          {pending ? "Memproses…" : confirmLabel}
        </button>
      </div>
      <button type="button" autoFocus onClick={onClose} className="sheet-glass press mt-2 min-h-[56px] w-full rounded-full text-[17px] font-semibold"><span className="text-brand">Batal</span></button>
    </dialog>
  );
}

/* ---------------------------------------------------------- Segmen */

export function Segmented<T extends string>({ value, onChange, options, label, onNavy = false }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; onNavy?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx("relative grid rounded-full p-[3px]", onNavy ? "glass-dark" : "bg-ink/[0.08]")} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span aria-hidden className="lens absolute inset-y-[3px] left-[3px] rounded-full transition-transform duration-[380ms] ease-[cubic-bezier(.3,1.3,.5,1)]" style={{ width: `calc((100% - 6px) / ${options.length})`, transform: `translateX(${Math.max(0, options.findIndex((o) => o.value === value)) * 100}%)` }} />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx("relative min-h-10 rounded-full px-2 text-[13px] font-semibold transition-colors", value === o.value ? "text-ink" : onNavy ? "text-white" : "text-ink-2")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Kolom isian gaya iOS di dalam kelompok: label kiri, input polos rata kanan. */
export function InlineField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <li className="flex min-h-[52px] items-center gap-3 pl-4 pr-4">
      <label htmlFor={id} className="w-28 shrink-0 text-[15px] text-ink">{label}</label>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

export const inlineInputCls = "block w-full min-h-11 bg-transparent text-right text-[15px] text-ink placeholder:text-ink-2/70 focus:outline-none focus-visible:outline-none";
