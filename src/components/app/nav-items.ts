import {
  LayoutDashboard, ArrowLeftRight, TrendingUp, TrendingDown, PieChart, Target, CalendarClock, Landmark, FileBarChart, Users, Settings,
} from "lucide-react";

export const NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: LayoutDashboard },
  { href: "/transaksi", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/pemasukan", label: "Pemasukan", icon: TrendingUp },
  { href: "/pengeluaran", label: "Pengeluaran", icon: TrendingDown },
  { href: "/anggaran", label: "Anggaran", icon: PieChart },
  { href: "/tujuan", label: "Tujuan Tabungan", icon: Target },
  { href: "/tagihan", label: "Tagihan & Pembayaran", icon: CalendarClock },
  { href: "/utang", label: "Utang & Cicilan", icon: Landmark },
  { href: "/laporan", label: "Laporan", icon: FileBarChart },
  { href: "/anggota", label: "Anggota Keluarga", icon: Users },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
] as const;

export const NAV_GROUPS = [
  { label: "Utama", hrefs: ["/", "/transaksi", "/pemasukan", "/pengeluaran"] },
  { label: "Perencanaan", hrefs: ["/anggaran", "/tujuan", "/tagihan", "/utang", "/laporan"] },
  { label: "Keluarga", hrefs: ["/anggota", "/pengaturan"] },
] as const;

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
