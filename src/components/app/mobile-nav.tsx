"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import clsx from "clsx";
import { LayoutDashboard, ArrowLeftRight, Repeat, WalletCards, Menu, Plus, X, LogOut, ChevronRight } from "lucide-react";
import { NAV_GROUPS, NAV_ITEMS, NAV_HUE, isActive } from "./nav-items";
import { signOut } from "@/app/(auth)/actions";

export function MobileNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  const pathname = usePathname();
  const menuRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    menuRef.current?.close();
  }, [pathname]);

  const cell = "press flex h-12 min-w-9 items-center justify-center gap-2 rounded-full text-[13px] font-semibold";
  const tab = (href: string, label: string, Icon: typeof Menu) => {
    const active = isActive(pathname, href);
    return (
      <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} className={clsx(cell, active ? "hue-fill px-3.5" : "flex-1 text-ink")}>
        <Icon size={21} className="shrink-0" aria-hidden />
        {active && <span className="max-[379px]:hidden">{label}</span>}
      </Link>
    );
  };

  return (
    <>
      <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-30 mx-auto flex max-w-md items-center gap-2 lg:hidden">
        <nav aria-label="Navigasi bawah" className="glass-bar flex min-w-0 flex-1 items-center rounded-full p-1.5">
          {tab("/", "Beranda", LayoutDashboard)}
          {tab("/kartu", "Kartu", WalletCards)}
          {tab("/transaksi", "Transaksi", ArrowLeftRight)}
          {tab("/langganan", "Langganan", Repeat)}
          <button type="button" onClick={() => menuRef.current?.showModal()} className={clsx(cell, "flex-1 text-ink")} aria-haspopup="dialog" aria-label="Menu lainnya">
            <Menu size={21} aria-hidden />
          </button>
        </nav>
        <button type="button" onClick={onQuickAdd} className="press grid size-[62px] shrink-0 place-items-center rounded-full text-[#fff] shadow-[0_10px_26px_-8px_rgba(0,0,0,.55)] [background:#121216] dark:text-[#121216] dark:[background:#fff]" aria-label="Catat transaksi">
          <Plus size={28} aria-hidden />
        </button>
      </div>

      <dialog ref={menuRef} aria-label="Semua menu" className="sheet-glass mx-2 mb-2 mt-auto max-h-[88dvh] w-[calc(100%-1rem)] max-w-none overflow-y-auto rounded-[34px] p-0 backdrop:bg-black/60 backdrop:backdrop-blur-[3px] lg:hidden" onClick={(e) => e.target === menuRef.current && menuRef.current?.close()}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <p className="font-display text-[17px] font-semibold">Menu</p>
          <button onClick={() => menuRef.current?.close()} className="grid size-11 place-items-center rounded-full hover:bg-canvas" aria-label="Tutup menu"><X size={20} aria-hidden /></button>
        </div>
        <div className="space-y-5 px-4 pb-2">
          {NAV_GROUPS.map((g) => (
            <section key={g.label}>
              <h3 className="mb-1.5 px-4 text-[13px] font-medium text-ink-2">{g.label}</h3>
              <ul className="overflow-hidden rounded-[20px] bg-white [&>li+li]:relative [&>li+li]:before:absolute [&>li+li]:before:left-[60px] [&>li+li]:before:right-0 [&>li+li]:before:top-0 [&>li+li]:before:h-px [&>li+li]:before:bg-ink/10">
                {NAV_ITEMS.filter((n) => (g.hrefs as readonly string[]).includes(n.href)).map(({ href, label, icon: Icon }) => {
                  const active = isActive(pathname, href);
                  return (
                    <li key={href}>
                      <Link href={href} aria-current={active ? "page" : undefined} className={clsx("flex min-h-[52px] items-center gap-3.5 pl-4 pr-3", active && "bg-brand-soft")}>
                        <span className="grid size-[30px] shrink-0 place-items-center rounded-[9px] hue-fill" data-hue={NAV_HUE[href]} aria-hidden><Icon size={17} /></span>
                        <span className={clsx("flex-1 text-[15px]", active ? "font-semibold text-brand" : "font-medium text-ink")}>{label}</span>
                        <ChevronRight size={18} className="text-ink-2" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <form action={signOut} className="px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
          <button className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[20px] bg-white text-[15px] font-semibold text-danger"><LogOut size={18} aria-hidden />Keluar</button>
        </form>
      </dialog>
    </>
  );
}
