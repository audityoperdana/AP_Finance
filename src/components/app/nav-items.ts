import {
  LayoutDashboard, ArrowLeftRight, TrendingUp, TrendingDown, PieChart, Target, CalendarClock, CreditCard, FileBarChart, Users, Settings, Gift, WalletCards, Repeat,
} from "lucide-react";

export const NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: LayoutDashboard },
  { href: "/kartu", label: "Kartu & Rekening", icon: WalletCards },
  { href: "/transaksi", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/pemasukan", label: "Pemasukan", icon: TrendingUp },
  { href: "/pengeluaran", label: "Pengeluaran", icon: TrendingDown },
  { href: "/anggaran", label: "Anggaran", icon: PieChart },
  { href: "/tujuan", label: "Tujuan Tabungan", icon: Target },
  { href: "/langganan", label: "Langganan", icon: Repeat },
  { href: "/tagihan", label: "Tagihan Rutin", icon: CalendarClock },
  { href: "/utang", label: "Cicilan & Kartu", icon: CreditCard },
  { href: "/wishlist", label: "Wishlist", icon: Gift },
  { href: "/laporan", label: "Laporan", icon: FileBarChart },
  { href: "/anggota", label: "Anggota Keluarga", icon: Users },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
] as const;

export const NAV_GROUPS = [
  { label: "Utama", hrefs: ["/", "/kartu", "/transaksi", "/pemasukan", "/pengeluaran"] },
  { label: "Perencanaan", hrefs: ["/anggaran", "/langganan", "/tagihan", "/utang", "/wishlist", "/tujuan", "/laporan"] },
  { label: "Keluarga", hrefs: ["/anggota", "/pengaturan"] },
] as const;

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

/** Warna kotak ikon per menu (gaya Pengaturan iOS). Putih di atasnya >= 4.5:1. */
export const NAV_TILE: Record<string, string> = {
  "/": "#16305a", "/transaksi": "#334155", "/kartu": "#1d4ed8", "/langganan": "#7c3aed", "/pemasukan": "#14532d", "/pengeluaran": "#8e0a16",
  "/anggaran": "#6b2c00", "/tujuan": "#155e75", "/tagihan": "#5b21b6", "/utang": "#9d174d",
  "/laporan": "#1e40af", "/wishlist": "#a21caf", "/anggota": "#0f766e", "/pengaturan": "#475569",
};
