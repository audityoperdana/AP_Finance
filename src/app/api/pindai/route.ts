import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readImage } from "@/lib/read-image";
import { todayJakarta } from "@/lib/format";

// Pemindai struk/tangkapan layar.
export const runtime = "nodejs";
export const maxDuration = 60;

const ScanSchema = z.object({
  is_financial: z.boolean().describe("false jika gambar bukan struk, nota, bukti transfer, atau riwayat transaksi"),
  merchant: z.string().nullable().describe("Nama toko/penerima/pengirim, jika terlihat"),
  date: z.string().nullable().describe("Tanggal transaksi dalam format YYYY-MM-DD, jika terlihat"),
  entries: z
    .array(
      z.object({
        type: z.enum(["expense", "income"]),
        amount: z.number().int().describe("Nominal dalam rupiah penuh, bilangan bulat tanpa titik/koma"),
        description: z.string().describe("Keterangan singkat dalam Bahasa Indonesia, maks. 60 karakter"),
        category: z.string().nullable().describe("Salah satu nama kategori dari daftar yang diberikan, persis sama; null jika tidak ada yang cocok"),
      }),
    )
    .describe("Satu baris per transaksi. Untuk satu struk belanja, satu baris berisi TOTAL akhir yang dibayar (setelah diskon/pajak), bukan per item."),
});

export async function POST(req: NextRequest) {
  return readImage(req, ScanSchema, {
    unreadable: "Struk tidak terbaca. Coba foto yang lebih jelas.",
    instruction:
      "Anda membaca struk belanja, nota, bukti transfer, dan tangkapan layar riwayat transaksi (m-banking, e-wallet, marketplace, paylater) untuk aplikasi keuangan keluarga di Indonesia. " +
      "Ambil hanya angka yang benar-benar terlihat; jangan mengarang. Mata uang rupiah: '25.000' berarti 25000. " +
      "Uang keluar = expense, uang masuk = income. Abaikan saldo, limit, poin, dan promo yang bukan transaksi.",
    prompt: async (supabase) => {
      const { data: cats } = await supabase.from("categories").select("name, kind").is("archived_at", null);
      const names = (kind: string) => (cats ?? []).filter((c) => c.kind === kind).map((c) => c.name).join(", ") || "-";
      return `Hari ini ${todayJakarta()} (WIB). Kategori pengeluaran: ${names("expense")}. Kategori pemasukan: ${names("income")}. Ekstrak transaksinya.`;
    },
    reply: (out) => {
      if (!out.is_financial || out.entries.length === 0) return NextResponse.json({ error: "Tidak ada transaksi yang terdeteksi di gambar ini." }, { status: 422 });
      const date = out.date && /^\d{4}-\d{2}-\d{2}$/.test(out.date) && out.date <= todayJakarta() ? out.date : null;
      const entries = out.entries
        .filter((e) => Number.isFinite(e.amount) && e.amount > 0 && e.amount < 1_000_000_000_000)
        .slice(0, 50)
        .map((e) => ({ ...e, amount: Math.round(e.amount), description: e.description.slice(0, 120) }));
      return NextResponse.json({ merchant: out.merchant, date, entries });
    },
  });
}
