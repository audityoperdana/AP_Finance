"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import clsx from "clsx";
import { LogOut, Menu, X } from "lucide-react";
import { NAV_GROUPS, NAV_ITEMS, NAV_HUE, isActive } from "./nav-items";
import { signOut } from "@/app/(auth)/actions";

/** Menu lengkap di ponsel. Dibuka dari logo di kiri atas, jadi bagian bawah layar kosong. */
export function MobileMenu({ initial }: { initial: string }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();

  useEffect(() => { ref.current?.close(); }, [pathname]);

  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} aria-haspopup="dialog" aria-label="Buka menu" className="press glass-dark relative grid size-11 shrink-0 place-items-center rounded-[10px] font-display text-base font-bold lg:hidden">
        {initial}
        <span aria-hidden className="absolute -bottom-1 -right-1 grid size-[18px] place-items-center rounded-[5px] bg-on-canvas text-[#fff] dark:text-[#121216]"><Menu size={12} strokeWidth={2.8} /></span>
      </button>

      <dialog ref={ref} aria-label="Menu" className="menu-drop sheet-glass ml-3 mr-auto mt-[calc(env(safe-area-inset-top)+4.25rem)] max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-5rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-[20px] p-0 backdrop:bg-black/60 backdrop:backdrop-blur-[3px] lg:hidden" onClick={(e) => e.target === ref.current && close()}>
        <nav aria-label="Menu utama" className="space-y-3 p-3">
          {NAV_GROUPS.map((g, i) => (
            <section key={g.label} aria-label={g.label}>
              <div className={clsx("flex items-center justify-between pl-2", i === 0 && "-mt-1")}>
                <h3 className="py-1 text-[13px] font-medium text-ink-2">{g.label}</h3>
                {i === 0 && <button type="button" onClick={close} className="grid size-11 place-items-center rounded-[10px] text-ink-2 hover:bg-ink/5" aria-label="Tutup menu"><X size={20} aria-hidden /></button>}
              </div>
              <ul className="grid grid-cols-2 gap-1.5">
                {NAV_ITEMS.filter((n) => (g.hrefs as readonly string[]).includes(n.href)).map(({ href, label, icon: Icon }) => {
                  const active = isActive(pathname, href);
                  return (
                    <li key={href}>
                      <Link href={href} onClick={active ? close : undefined} aria-current={active ? "page" : undefined} className={clsx("press flex min-h-12 items-center gap-[clamp(6px,2.4vw,10px)] rounded-[11px] px-2 text-[clamp(12px,3.6vw,14px)] leading-tight", active ? "bg-ink/[.14] font-semibold" : "bg-ink/[.05] font-medium")}>
                        <span className="hue-fill grid size-8 shrink-0 place-items-center rounded-[8px]" data-hue={NAV_HUE[href]} aria-hidden><Icon size={17} /></span>
                        <span className="min-w-0 text-ink">{label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
        <form action={signOut} className="px-3 pb-3">
          <button className="press flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-ink/[.05] text-[14px] font-semibold text-danger"><LogOut size={17} aria-hidden />Keluar</button>
        </form>
      </dialog>
    </>
  );
}
