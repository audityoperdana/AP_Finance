"use client";

import dynamic from "next/dynamic";

// Pustaka grafik (recharts) lebih besar dari sisa halamannya, jadi diunduh terpisah setelah halaman bisa dipakai.
const wait = (h: string) => function ChartWait() { return <div role="status" className={`${h} animate-pulse rounded-[14px] bg-ink/5`}><span className="sr-only">Memuat grafik…</span></div>; };

export const CategoryDonut = dynamic(() => import("./charts").then((m) => m.CategoryDonut), { ssr: false, loading: wait("h-64") });
export const SubscriptionSpendChart = dynamic(() => import("./charts").then((m) => m.SubscriptionSpendChart), { ssr: false, loading: wait("h-56") });
