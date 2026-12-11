"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { LogOut, Wallet } from "lucide-react";
import { NAV_ITEMS, isActive } from "./nav-items";
import { signOut } from "@/app/(auth)/actions";

export function Sidebar({ familyName, displayName, role }: { familyName: string; displayName: string; role: string }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid size-9 place-items-center rounded-xl bg-hero text-white" aria-hidden><Wallet size={18} /></span>
        <div className="min-w-0">
          <p className="font-display truncate text-[15px] font-extrabold">{familyName}</p>
          <p className="truncate text-xs text-ink-2">{displayName} · {role === "admin" ? "Administrator" : "Anggota"}</p>
        </div>
      </div>
      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium",
                    active ? "bg-brand-soft font-semibold text-brand" : "text-ink-2 hover:bg-canvas hover:text-ink",
                  )}
                >
                  <Icon size={18} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <form action={signOut} className="border-t border-line p-3">
        <button className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-2 hover:bg-canvas hover:text-ink">
          <LogOut size={18} aria-hidden /> Keluar
        </button>
      </form>
    </aside>
  );
}
