"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import clsx from "clsx";
import { LayoutDashboard, ArrowLeftRight, PieChart, Menu, Plus, X, LogOut } from "lucide-react";
import { NAV_GROUPS, NAV_ITEMS, isActive } from "./nav-items";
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
      <Link href={href} aria-current={active ? "page" : undefined} className={clsx("flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", active ? "text-brand" : "text-ink-2")}>
        <Icon size={22} aria-hidden />
        {label}
      </Link>
    );
  };

  return (
    <>
      <nav aria-label="Navigasi bawah" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-stretch">
          {tab("/", "Beranda", LayoutDashboard)}
          {tab("/transaksi", "Transaksi", ArrowLeftRight)}
          <div className="flex flex-1 items-center justify-center">
            <button onClick={onQuickAdd} className="-mt-6 grid size-14 place-items-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 hover:bg-brand-hover" aria-label="Catat transaksi">
              <Plus size={28} aria-hidden />
            </button>
          </div>
          {tab("/anggaran", "Anggaran", PieChart)}
          <button onClick={() => menuRef.current?.showModal()} className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-ink-2" aria-haspopup="dialog">
            <Menu size={22} aria-hidden />
            Lainnya
          </button>
        </div>
      </nav>

      <dialog ref={menuRef} aria-label="Semua menu" className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-3xl bg-surface p-0 backdrop:bg-ink/40 lg:hidden" onClick={(e) => e.target === menuRef.current && menuRef.current?.close()}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <p className="font-display text-lg font-extrabold">Menu</p>
          <button onClick={() => menuRef.current?.close()} className="grid size-11 place-items-center rounded-full hover:bg-canvas" aria-label="Tutup menu"><X size={20} aria-hidden /></button>
        </div>
        {NAV_GROUPS.map((g) => (
          <div key={g.label} className="px-4 pb-3">
            <p className="pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{g.label}</p>
            <ul className="grid grid-cols-3 gap-2">
              {NAV_ITEMS.filter((n) => (g.hrefs as readonly string[]).includes(n.href)).map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link href={href} className={clsx("flex h-full min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center text-xs font-semibold", isActive(pathname, href) ? "border-brand/30 bg-brand-soft text-brand" : "border-line text-ink")}>
                    <Icon size={20} aria-hidden />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <form action={signOut} className="border-t border-line px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <button className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-ink-2 hover:bg-canvas"><LogOut size={18} aria-hidden />Keluar</button>
        </form>
      </dialog>
    </>
  );
}
