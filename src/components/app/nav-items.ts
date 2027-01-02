import {
  LayoutDashboard, ArrowLeftRight, TrendingUp, TrendingDown, PieChart, Target, CalendarClock, CreditCard, FileBarChart, Users, Settings, Gift, Repeat, Nfc,
} from "lucide-react";

export const NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: LayoutDashboard },
  { href: "/transaksi", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/pemasukan", label: "Pemasukan", icon: TrendingUp },
  { href: "/pengeluaran", label: "Pengeluaran", icon: TrendingDown },
  { href: "/kartu/emoney", label: "E-money & Flazz", icon: Nfc },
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
  { label: "Utama", hrefs: ["/", "/transaksi", "/pemasukan", "/pengeluaran", "/kartu/emoney"] },
  { label: "Perencanaan", hrefs: ["/anggaran", "/langganan", "/tagihan", "/utang", "/wishlist", "/tujuan", "/laporan"] },
  { label: "Keluarga", hrefs: ["/anggota", "/pengaturan"] },
] as const;

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export type Hue = "blue" | "sky" | "cyan" | "teal" | "green" | "amber" | "orange" | "red" | "pink" | "violet" | "slate";

/** Warna tiap bagian. Nilai warnanya ada di globals.css (blok "Rona"). */
export const NAV_HUE: Record<(typeof NAV_ITEMS)[number]["href"], Hue> = {
  "/": "blue", "/transaksi": "blue", "/pemasukan": "green", "/pengeluaran": "red", "/kartu/emoney": "amber",
  "/anggaran": "cyan", "/tujuan": "teal", "/langganan": "pink", "/tagihan": "orange", "/utang": "violet",
  "/wishlist": "amber", "/laporan": "blue", "/anggota": "teal", "/pengaturan": "slate",
};

export function hueFor(pathname: string): Hue {
  if (isActive(pathname, "/otomatis") || isActive(pathname, "/suara")) return "violet"; // dibuka dari Pengaturan, tidak ada di menu
  const item = NAV_ITEMS.find((n) => n.href !== "/" && isActive(pathname, n.href));
  return NAV_HUE[item?.href ?? "/"];
}
