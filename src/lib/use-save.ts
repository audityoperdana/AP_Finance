"use client";

import { useEffect, useState, useTransition } from "react";

/**
 * useTransition untuk menyimpan. Sesekali halaman baru dari server sudah datang tetapi React tidak melanjutkannya,
 * sehingga tombol berhenti di "Menyimpan…" walau datanya sudah tersimpan. Pembaruan kecil berkala membuatnya lanjut.
 */
export function useSave(): [boolean, (action: () => void | Promise<void>) => void] {
  const [pending, start] = useTransition();
  const [, nudge] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => nudge((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [pending]);
  return [pending, start];
}
