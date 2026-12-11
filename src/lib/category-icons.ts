import {
  Baby, Banknote, BookOpen, Bus, Car, Coffee, Droplets, Fuel, Gamepad2, Gift, GraduationCap, HandCoins, Heart, Home, Landmark,
  Laptop, Lightbulb, ParkingCircle, Plane, Receipt, Scissors, Shield, Shirt, ShoppingBag, ShoppingCart, Sparkles, Store, Tag,
  TrendingUp, Trophy, Users, Utensils, Wifi, Wrench, type LucideIcon,
} from "lucide-react";

const BY_NAME: [RegExp, LucideIcon][] = [
  [/gaji/i, Banknote], [/usaha/i, Store], [/freelance/i, Laptop], [/investasi/i, TrendingUp], [/bonus/i, Gift],
  [/dapur|grocer/i, ShoppingCart], [/listrik/i, Lightbulb], [/^air$/i, Droplets], [/internet/i, Wifi], [/perlengkapan/i, Home],
  [/art|asisten/i, Users], [/perbaikan|perawatan$|servis/i, Wrench], [/makan/i, Utensils], [/hiburan/i, Gamepad2],
  [/^belanja$|belanja pribadi/i, ShoppingBag], [/aktivitas/i, Heart], [/liburan|wisata/i, Plane], [/sekolah/i, GraduationCap],
  [/les|bimbel|buku/i, BookOpen], [/ekstra/i, Trophy], [/uang saku/i, HandCoins], [/kesehatan/i, Heart], [/bensin/i, Fuel],
  [/parkir/i, ParkingCircle], [/tol/i, Car], [/transportasi umum/i, Bus], [/pakaian/i, Shirt], [/perawatan diri/i, Scissors],
  [/hobi/i, Sparkles], [/kpr|rumah/i, Home], [/kendaraan/i, Car], [/asuransi/i, Shield], [/kartu kredit|pinjaman/i, Landmark],
  [/pajak/i, Receipt], [/anak/i, Baby], [/kopi|ngopi/i, Coffee],
];

const BY_GROUP: Record<string, LucideIcon> = {
  "Rumah Tangga": Home, "Keluarga & Gaya Hidup": Heart, Anak: Baby, Transportasi: Car, Pribadi: ShoppingBag,
  "Kewajiban Keuangan": Landmark, Pemasukan: Banknote,
};

export function categoryIcon(name: string, group?: string): LucideIcon {
  for (const [re, icon] of BY_NAME) if (re.test(name)) return icon;
  return (group && BY_GROUP[group]) || Tag;
}

/** Warna aksen per kelompok (selalu didampingi teks; kontras >= 4.5:1 pada latar lembut) */
export const GROUP_TONE: Record<string, { fg: string; bg: string }> = {
  "Rumah Tangga": { fg: "#1e3a8a", bg: "#e8eefb" },
  "Keluarga & Gaya Hidup": { fg: "#9d174d", bg: "#fce7f3" },
  Anak: { fg: "#6d28d9", bg: "#f1e9fe" },
  Transportasi: { fg: "#0e7490", bg: "#e0f4f8" },
  Pribadi: { fg: "#b54708", bg: "#fef3e7" },
  "Kewajiban Keuangan": { fg: "#475569", bg: "#eef1f5" },
  Pemasukan: { fg: "#0f7b4a", bg: "#e7f5ee" },
};

export function groupTone(group?: string) {
  return (group && GROUP_TONE[group]) || { fg: "#475569", bg: "#eef1f5" };
}
