"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import clsx from "clsx";
import { LayoutDashboard, ArrowLeftRight, PieChart, Menu, Plus, X, LogOut, ChevronRight } from "lucide-react";
import { NAV_GROUPS, NAV_ITEMS, NAV_TILE, isActive } from "./nav-items";
import { signOut } from "@/app/(auth)/actions";

export function MobileNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  const pathname = usePathname();
  const menuRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    menuRef.current?.close();
  }, [pathname]);

  const tab = (href: string, label: string, Icon: typeof Menu) => {
    const active = isActive(pathname, href);
    return (
      <Link href={href} aria-current={active ? "page" : undefined} className={clsx("press flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold", active ? "lens text-brand" : "text-ink-2")}>
        <Icon size={22} aria-hidden />
        {label}
      </Link>
    );
  };

  return (
    <>
      <nav aria-label="Navigasi bawah" className="glass-bar fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-30 rounded-full p-1 lg:hidden">
        <div className="mx-auto flex max-w-xl items-stretch">
          {tab("/", "Beranda", LayoutDashboard)}
          {tab("/transaksi", "Transaksi", ArrowLeftRight)}
          <div className="flex flex-1 items-center justify-center">
            <button onClick={onQuickAdd} className="press grid size-[52px] place-items-center rounded-full bg-brand text-white hover:bg-brand-hover" aria-label="Catat transaksi">
              <Plus size={28} aria-hidden />
            </button>
          </div>
          {tab("/anggaran", "Anggaran", PieChart)}
          <button onClick={() => menuRef.current?.showModal()} className="press flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold text-ink-2" aria-haspopup="dialog">
            <Menu size={22} aria-hidden />
            Lainnya
          </button>
        </div>
      </nav>

      <dialog ref={menuRef} aria-label="Semua menu" className="sheet-glass mx-2 mb-2 mt-auto max-h-[88dvh] w-[calc(100%-1rem)] max-w-none overflow-y-auto rounded-[34px] p-0 backdrop:bg-[#06101f]/45 backdrop:backdrop-blur-[3px] lg:hidden" onClick={(e) => e.target === menuRef.current && menuRef.current?.close()}>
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
                        <span className="grid size-[30px] shrink-0 place-items-center rounded-[8px] text-white" style={{ background: NAV_TILE[href] }} aria-hidden><Icon size={17} /></span>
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
