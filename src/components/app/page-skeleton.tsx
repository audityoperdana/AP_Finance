"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Kerangka halaman: tampil seketika saat tautan diketuk, sementara datanya diambil.
 * Sengaja bukan loading.tsx: dengan batas Suspense-nya, data baru setelah menyimpan di Beranda sering tidak tergambar (Next 15.5).
 */
export function PageSkeleton({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [from, setFrom] = useState<string | null>(null); // halaman tempat tautan diketuk
  if (from !== null && from !== pathname) setFrom(null); // halaman barunya sudah datang
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      // defaultPrevented = sudah ditangani <Link>; tab baru dan unduhan tidak ikut
      if (!e.defaultPrevented || !a || a.origin !== location.origin || a.pathname === pathname) return;
      setFrom(pathname);
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [pathname]);
  useEffect(() => {
    if (from === null) return;
    const stop = () => setFrom(null);
    const t = setTimeout(stop, 10000); // gagal atau dialihkan balik: tampilkan lagi halamannya
    window.addEventListener("popstate", stop);
    return () => { clearTimeout(t); window.removeEventListener("popstate", stop); };
  }, [from]);
  return (
    <>
      {from !== null && <Bones />}
      <div hidden={from !== null}>{children}</div>
    </>
  );
}

function Bones() {
  return (
    <div role="status" data-skeleton className="space-y-5">
      <span className="sr-only">Memuat…</span>
      <div aria-hidden className="animate-pulse space-y-5">
        <div className="h-44 rounded-[18px] bg-on-canvas/10" />
        <div className="h-5 w-32 rounded-[6px] bg-on-canvas/10" />
        <div className="space-y-px overflow-hidden rounded-[18px]">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[60px] bg-on-canvas/10" />)}
        </div>
      </div>
    </div>
  );
}
