"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";

/** Satu kotak dengan tab menyamping. closed = tertutup sampai salah satu tab diketuk; ketuk lagi untuk menutup. Isinya bisa digeser ke samping. */
export function FoldTabs({ label, heading, tabs, closed = false, initial = 0 }: { label: string; heading?: ReactNode; tabs: { id: string; label: string; content: ReactNode }[]; closed?: boolean; initial?: number }) {
  const [active, setActive] = useState<number | null>(closed ? null : initial);
  const [seen, setSeen] = useState<number[]>(closed ? [] : [initial]); // isi tab baru dibuat saat pertama dibuka, supaya halaman lebih cepat siap
  if (active !== null && !seen.includes(active)) setSeen([...seen, active]);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = ((active ?? 0) + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setActive(next);
    refs.current[next]?.focus();
  };
  return (
    <section aria-label={label} className="glass rounded-[18px] p-4">
      {heading}
      <div role="tablist" aria-label={label} onKeyDown={onKey} className="grid gap-1 rounded-[10px] bg-ink/[.08] p-[3px]" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((t, i) => (
          <button key={t.id} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`${base}-${t.id}`} aria-selected={i === active} aria-controls={`${base}-${t.id}-isi`} tabIndex={i === (active ?? 0) ? 0 : -1} onClick={() => setActive(closed && i === active ? null : i)} className={clsx("min-h-10 truncate rounded-[8px] px-1 text-[13px] font-semibold", i === active ? "lens text-ink" : "text-ink-2")}>{t.label}</button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.id} role="tabpanel" id={`${base}-${t.id}-isi`} aria-labelledby={`${base}-${t.id}`} hidden={i !== active}
          className="pt-4 [animation:rise_.35s_cubic-bezier(.2,.8,.2,1)]" style={{ touchAction: "pan-y" }}
          onPointerDown={(e) => { swipe.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY }; }}
          onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s || active === null) return;
            const dx = e.clientX - s.x;
            if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(e.clientY - s.y)) setActive(Math.max(0, Math.min(tabs.length - 1, active + (dx < 0 ? 1 : -1))));
          }}
        >{seen.includes(i) && t.content}</div>
      ))}
    </section>
  );
}
