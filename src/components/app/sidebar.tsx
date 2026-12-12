"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { LogOut, Wallet } from "lucide-react";
import { NAV_GROUPS, NAV_ITEMS, isActive } from "./nav-items";
import { signOut } from "@/app/(auth)/actions";

export function Sidebar({ familyName, displayName, role }: { familyName: string; displayName: string; role: string }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-3 hidden w-64 shrink-0 flex-col glass-dark m-3 h-[calc(100dvh-1.5rem)] rounded-[1.75rem] lg:flex">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid size-9 place-items-center rounded-xl bg-white text-brand" aria-hidden><Wallet size={18} /></span>
        <div className="min-w-0">
          <p className="font-display truncate text-[15px] font-bold">{familyName}</p>
          <p className="truncate text-xs text-white/85">{displayName} · {role === "admin" ? "Administrator" : "Anggota"}</p>
        </div>
      </div>
      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3">
        {NAV_GROUPS.map((g) => (
          <div key={g.label} className="mb-4">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/75">{g.label}</p>
            <ul className="space-y-0.5">
              {NAV_ITEMS.filter((n) => (g.hrefs as readonly string[]).includes(n.href)).map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium",
                        active ? "bg-white font-semibold text-brand shadow-sm" : "text-white/90 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Icon size={18} aria-hidden />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <form action={signOut} className="border-t border-white/15 p-3">
        <button className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-white/90 hover:bg-white/10 hover:text-white">
          <LogOut size={18} aria-hidden /> Keluar
        </button>
      </form>
    </aside>
  );
}
