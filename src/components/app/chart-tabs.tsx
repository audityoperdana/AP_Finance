"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";

/** Tab grafik untuk ponsel (pola WAI-ARIA Tabs, navigasi panah kiri/kanan). */
export function ChartTabs({ tabs }: { tabs: { id: string; label: string; title: string; subtitle?: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(0);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (active + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setActive(next);
    refs.current[next]?.focus();
  };
  const t = tabs[active];
  return (
    <section className="glass rounded-[var(--radius-card)] p-4">
      <div role="tablist" aria-label="Grafik" className="mb-4 grid grid-cols-3 gap-1 rounded-full bg-canvas p-1" onKeyDown={onKey}>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => { refs.current[i] = el; }}
            role="tab"
            id={`${base}-tab-${tab.id}`}
            aria-selected={i === active}
            aria-controls={`${base}-panel-${tab.id}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={clsx("min-h-10 rounded-full text-sm font-semibold", i === active ? "bg-surface text-ink shadow-sm" : "text-ink-2")}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panel-${t.id}`} aria-labelledby={`${base}-tab-${t.id}`}>
        <h2 className="font-display text-base font-bold">{t.title}</h2>
        {t.subtitle && <p className="mb-3 text-sm text-ink-2">{t.subtitle}</p>}
        {t.content}
      </div>
    </section>
  );
}
