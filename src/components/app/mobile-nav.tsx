"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import clsx from "clsx";
import { LogOut, Menu, X } from "lucide-react";
import { NAV_GROUPS, NAV_ITEMS, NAV_HUE, isActive } from "./nav-items";
import { signOut } from "@/app/(auth)/actions";

/** Menu lengkap di ponsel: sidebar yang bergeser masuk dari kiri. Bagian bawah layar tetap kosong. */
export function MobileMenu({ familyName, displayName }: { familyName: string; displayName: string }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const close = () => ref.current?.close();

  useEffect(() => { ref.current?.close(); }, [pathname]);

  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} aria-haspopup="dialog" aria-label="Buka menu" className="press glass-dark grid size-11 shrink-0 place-items-center rounded-[10px] lg:hidden">
        <Menu size={22} strokeWidth={2.2} aria-hidden />
      </button>

      <dialog
        ref={ref}
        aria-label="Menu"
        className="menu-side sheet-glass m-0 h-dvh max-h-none w-[min(80vw,310px)] max-w-none overflow-hidden rounded-r-[22px] border-y-0 border-l-0 p-0 backdrop:bg-black/60 lg:hidden"
        onClick={(e) => e.target === ref.current && close()}
        onTouchStart={(e) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          if (!start.current) return;
          const dx = e.changedTouches[0].clientX - start.current.x;
          const dy = e.changedTouches[0].clientY - start.current.y;
          start.current = null;
          if (dx < -50 && Math.abs(dx) > Math.abs(dy) * 1.5) close();
        }}
      >
        <div className="flex h-full flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2 py-3 pl-5 pr-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[16px] font-bold leading-tight text-ink">{familyName}</p>
              <p className="truncate text-[13px] text-ink-2">{displayName}</p>
            </div>
            <button type="button" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-ink/5" aria-label="Tutup menu"><X size={20} aria-hidden /></button>
          </div>
          <nav aria-label="Menu utama" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3 pb-3">
            {NAV_GROUPS.map((g) => (
              <section key={g.label} aria-label={g.label}>
                <h3 className="px-2 pb-0.5 text-[13px] font-medium text-ink-2">{g.label}</h3>
                <ul>
                  {NAV_ITEMS.filter((n) => (g.hrefs as readonly string[]).includes(n.href)).map(({ href, label, icon: Icon }) => {
                    const active = isActive(pathname, href);
                    return (
                      <li key={href}>
                        <Link href={href} onClick={active ? close : undefined} aria-current={active ? "page" : undefined} className={clsx("press flex min-h-[46px] items-center gap-3 rounded-[11px] px-2 text-[15px] text-ink", active ? "bg-ink/[.14] font-semibold" : "font-medium")}>
                          <span className="hue-fill grid size-8 shrink-0 place-items-center rounded-[8px]" data-hue={NAV_HUE[href]} aria-hidden><Icon size={17} /></span>
                          {label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </nav>
          <form action={signOut} className="border-t border-ink/10 p-3">
            <button className="press flex min-h-11 w-full items-center gap-3 rounded-[10px] px-2 text-[15px] font-semibold text-danger"><span className="grid size-8 place-items-center" aria-hidden><LogOut size={18} /></span>Keluar</button>
          </form>
        </div>
      </dialog>
    </>
  );
}
