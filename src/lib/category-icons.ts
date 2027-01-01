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
  "Rumah Tangga": { fg: "#ffffff", bg: "#2f54eb" },
  "Keluarga & Gaya Hidup": { fg: "#ffffff", bg: "#d6246e" },
  Anak: { fg: "#ffffff", bg: "#7c3aed" },
  Transportasi: { fg: "#ffffff", bg: "#0880a8" },
  Pribadi: { fg: "#ffffff", bg: "#d9480f" },
  "Kewajiban Keuangan": { fg: "#ffffff", bg: "#5b6478" },
  Pemasukan: { fg: "#ffffff", bg: "#0b8a4b" },
};

export function groupTone(group?: string) {
  return (group && GROUP_TONE[group]) || { fg: "#ffffff", bg: "#5b6478" };
}
