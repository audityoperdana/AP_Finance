import { NextResponse, type NextRequest } from "next/server";
import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { todayJakarta } from "@/lib/format";

// Pemindai struk/tangkapan layar. Kunci API hanya ada di server (GEMINI_API_KEY di Vercel),
// tidak pernah dikirim ke peramban. Gambar tidak disimpan: hanya dibaca lalu dibuang.
export const runtime = "nodejs";
export const maxDuration = 60;

// Model gratis Gemini (Google AI Studio). Bisa diganti lewat GEMINI_MODEL tanpa ubah kode.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof TYPES)[number];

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

// Skema JSON untuk Gemini (tanpa kunci $schema yang tidak diperlukan).
const { $schema: _ignored, ...SCAN_JSON_SCHEMA } = z.toJSONSchema(ScanSchema);
void _ignored;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: "Pindai struk belum aktif. Admin bisa menyalakannya dengan menambahkan kunci AI di pengaturan Vercel." }, { status: 503 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("gambar");
  if (!(file instanceof File)) return NextResponse.json({ error: "Pilih gambar struk atau tangkapan layar." }, { status: 400 });
  if (!TYPES.includes(file.type as ImageType)) return NextResponse.json({ error: "Format gambar harus JPG, PNG, WEBP, atau GIF." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Ukuran gambar maksimal 5 MB." }, { status: 400 });

  const { data: cats } = await supabase.from("categories").select("name, kind").is("archived_at", null);
  const expenseCats = (cats ?? []).filter((c) => c.kind === "expense").map((c) => c.name);
  const incomeCats = (cats ?? []).filter((c) => c.kind === "income").map((c) => c.name);

  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: file.type, data } },
            {
              text:
                `Hari ini ${todayJakarta()} (WIB). Kategori pengeluaran: ${expenseCats.join(", ") || "-"}. ` +
                `Kategori pemasukan: ${incomeCats.join(", ") || "-"}. Ekstrak transaksinya.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction:
          "Anda membaca struk belanja, nota, bukti transfer, dan tangkapan layar riwayat transaksi (m-banking, e-wallet, marketplace, paylater) untuk aplikasi keuangan keluarga di Indonesia. " +
          "Ambil hanya angka yang benar-benar terlihat; jangan mengarang. Mata uang rupiah: '25.000' berarti 25000. " +
          "Uang keluar = expense, uang masuk = income. Abaikan saldo, limit, poin, dan promo yang bukan transaksi.",
        responseMimeType: "application/json",
        responseJsonSchema: SCAN_JSON_SCHEMA,
        temperature: 0,
      },
    });

    let raw: unknown = null;
    try { raw = JSON.parse(response.text ?? ""); } catch { raw = null; }
    const parsed = ScanSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Struk tidak terbaca. Coba foto yang lebih jelas." }, { status: 422 });
    const out = parsed.data;
    if (!out.is_financial || out.entries.length === 0) return NextResponse.json({ error: "Tidak ada transaksi yang terdeteksi di gambar ini." }, { status: 422 });

    const date = out.date && /^\d{4}-\d{2}-\d{2}$/.test(out.date) && out.date <= todayJakarta() ? out.date : null;
    const entries = out.entries
      .filter((e) => Number.isFinite(e.amount) && e.amount > 0 && e.amount < 1_000_000_000_000)
      .slice(0, 50)
      .map((e) => ({ ...e, amount: Math.round(e.amount), description: e.description.slice(0, 120) }));
    return NextResponse.json({ merchant: out.merchant, date, entries });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 429) return NextResponse.json({ error: "Kuota gratis pemindai hari ini habis atau sedang sibuk. Coba lagi nanti." }, { status: 429 });
      if (error.status === 400 && /api key/i.test(error.message)) return NextResponse.json({ error: "Kunci pemindai tidak valid. Periksa GEMINI_API_KEY di Vercel." }, { status: 503 });
      if (error.status === 401 || error.status === 403) return NextResponse.json({ error: "Kunci pemindai tidak valid. Periksa GEMINI_API_KEY di Vercel." }, { status: 503 });
      if (error.status === 400) return NextResponse.json({ error: "Gambar tidak bisa diproses. Coba gambar lain." }, { status: 400 });
      return NextResponse.json({ error: "Pemindai sedang bermasalah. Coba lagi nanti." }, { status: 502 });
    }
    throw error;
  }
}
