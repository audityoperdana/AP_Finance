"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Brand } from "@/lib/brands";
import { rupiah } from "@/lib/format";
import type { Account } from "@/lib/types";
import { BankCard } from "./bank-card";

const DRAG_START = 6; // px sebelum gerakan mouse dianggap geser, bukan klik

/**
 * Deretan kartu yang digeser. Di layar sentuh memakai scroll-snap bawaan peramban, jadi momentumnya asli.
 * Mouse bisa menyeret, papan tombol memakai panah kiri/kanan. Kartu tengah = kartu aktif.
 */
export function CardCarousel({ accounts, brands, owners, initialId, showBalance, onActive, onAdd }: { accounts: Account[]; brands: Brand[]; owners: Record<string, string>; initialId?: string; showBalance?: boolean; onActive?: (index: number) => void; onAdd?: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const slides = useRef<(HTMLElement | null)[]>([]);
  const count = accounts.length + (onAdd ? 1 : 0);
  const start = Math.max(0, accounts.findIndex((a) => a.id === initialId));
  const [active, setActive] = useState(start);
  const activeRef = useRef(start);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);

  const offsetOf = (i: number) => {
    const box = scroller.current, el = slides.current[i];
    return box && el ? el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2 : 0;
  };
  const go = useCallback((i: number, smooth = true) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.current?.scrollTo({ left: offsetOf(i), behavior: smooth && !still ? "smooth" : "instant" });
  }, []);

  /** Miringkan dan kecilkan kartu sesuai jaraknya dari tengah, langsung mengikuti jari. */
  const paint = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    const flat = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let nearest = 0, best = Infinity;
    slides.current.forEach((el, i) => {
      if (!el) return;
      const d = (box.scrollLeft - offsetOf(i)) / el.offsetWidth;
      if (Math.abs(d) < best) { best = Math.abs(d); nearest = i; }
      const p = Math.max(-1, Math.min(1, d));
      const inner = el.firstElementChild as HTMLElement;
      inner.style.transform = flat ? "" : `perspective(900px) rotateY(${(p * 14).toFixed(2)}deg) scale(${(1 - Math.abs(p) * 0.09).toFixed(3)})`;
      inner.style.opacity = (1 - Math.abs(p) * 0.08).toFixed(2);
    });
    if (nearest !== activeRef.current) { activeRef.current = nearest; setActive(nearest); onActive?.(nearest); }
  }, [onActive]);

  // Kartu ditambah/dihapus atau layar berubah ukuran: hitung ulang.
  useEffect(() => {
    slides.current.length = count;
    go(Math.min(activeRef.current, count - 1), false);
    paint();
    const ro = new ResizeObserver(() => { go(activeRef.current, false); paint(); });
    if (scroller.current) ro.observe(scroller.current);
    return () => ro.disconnect();
  }, [count, go, paint]);

  const endDrag = () => {
    const d = drag.current, box = scroller.current;
    if (!d || !box) return;
    drag.current = null;
    if (!d.moved) return;
    // Geseran pendek tetap pindah satu kartu, seperti di ponsel.
    const dir = Math.sign(box.scrollLeft - d.left);
    const from = Math.round(slides.current.findIndex((_, i) => Math.abs(offsetOf(i) - d.left) < 4));
    const target = Math.abs(box.scrollLeft - d.left) > 40 && activeRef.current === from ? from + dir : activeRef.current;
    go(Math.max(0, Math.min(count - 1, target)));
    setTimeout(() => { box.style.scrollSnapType = ""; box.style.cursor = ""; }, 350);
  };

  const slideCls = "w-[min(82%,340px)] shrink-0 snap-center snap-always";
  const label = (i: number) => (i < accounts.length ? accounts[i].name : "Tambah kartu");

  return (
    <div role="group" aria-roledescription="korsel" aria-label="Kartu bank" className="relative">
      <div
        ref={scroller}
        tabIndex={0}
        aria-label="Geser atau pakai panah kiri dan kanan untuk berpindah kartu"
        role="group"
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-[max(9%,calc(50%-170px))] pb-8 pt-1 [@media(pointer:fine)]:cursor-grab min-[428px]:-mx-5 sm:-mx-6"
        onScroll={() => requestAnimationFrame(paint)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          go(Math.max(0, Math.min(count - 1, activeRef.current + (e.key === "ArrowRight" ? 1 : -1))));
        }}
        onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button === 0) drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false }; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (!d.moved) {
            if (Math.abs(e.clientX - d.x) < DRAG_START) return;
            d.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.style.scrollSnapType = "none";
            e.currentTarget.style.cursor = "grabbing";
          }
          e.currentTarget.scrollLeft = d.left - (e.clientX - d.x);
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {accounts.map((a, i) => (
          <div key={a.id} ref={(el) => { slides.current[i] = el; }} className={slideCls} aria-current={i === active || undefined} onClick={() => { if (i !== activeRef.current) go(i); }}>
            <div className="will-change-transform">
              <BankCard account={a} brand={brands.find((b) => b.slug === a.brand)} holder={a.owner_user_id ? owners[a.owner_user_id] : "Bersama"} />
            </div>
          </div>
        ))}
        {onAdd && (
          <div ref={(el) => { slides.current[accounts.length] = el; }} className={slideCls}>
            <button type="button" onClick={onAdd} className="flex aspect-[1.586] w-full flex-col items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-on-canvas/40 bg-on-canvas/5 font-semibold text-on-canvas hover:bg-on-canvas/10">
              <span className="grid size-14 place-items-center rounded-full bg-on-canvas/10" aria-hidden><Plus size={28} /></span>
              Tambah kartu
            </button>
          </div>
        )}
      </div>

      {count > 1 && (
        <div className="-mt-4 flex items-center justify-center gap-2">
          <button type="button" aria-label="Kartu sebelumnya" disabled={active === 0} onClick={() => go(active - 1)} className="hidden size-11 place-items-center rounded-full text-on-canvas hover:bg-on-canvas/10 disabled:opacity-40 sm:grid"><ChevronLeft size={20} aria-hidden /></button>
          <div className="flex flex-wrap justify-center">
            {Array.from({ length: count }, (_, i) => (
              <button key={i} type="button" aria-label={label(i)} aria-current={i === active || undefined} onClick={() => go(i)} className="grid h-8 min-w-6 place-items-center">
                <span className={clsx("h-2 rounded-full transition-all duration-300", i === active ? "w-5 bg-on-canvas" : "w-2 bg-on-canvas/40")} />
              </button>
            ))}
          </div>
          <button type="button" aria-label="Kartu berikutnya" disabled={active === count - 1} onClick={() => go(active + 1)} className="hidden size-11 place-items-center rounded-full text-on-canvas hover:bg-on-canvas/10 disabled:opacity-40 sm:grid"><ChevronRight size={20} aria-hidden /></button>
        </div>
      )}
      {showBalance && active < accounts.length && (
        <p className="text-center text-sm text-on-canvas">
          {accounts[active].is_liability ? "Utang" : "Saldo"} {accounts[active].name}{" "}
          <span className="num font-semibold">{rupiah(accounts[active].is_liability ? Math.max(0, -accounts[active].balance) : accounts[active].balance)}</span>
        </p>
      )}
      <p className="sr-only" aria-live="polite">{label(active)}</p>
    </div>
  );
}
