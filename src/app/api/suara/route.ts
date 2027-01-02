import { NextResponse, type NextRequest } from "next/server";
import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

// Ubah rekaman suara menjadi teks. Hanya menyalin ucapan: nominal, kategori, dan akun dibaca aturan di lib/suara/parse.ts.
// Rekaman tidak disimpan dan kunci API hanya ada di server.
export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MAX_BYTES = 4 * 1024 * 1024; // batas badan permintaan Vercel 4,5 MB; 60 detik WAV 16 kHz = 1,9 MB

const Heard = z.object({
  transcript: z.string().describe("Salinan ucapan; kosong jika tidak ada ucapan"),
});
const { $schema: _ignored, ...HEARD_JSON_SCHEMA } = z.toJSONSchema(Heard);
void _ignored;

/** Alasan kegagalan masuk log server (tanpa isi ucapan), supaya bisa dilacak saat pengguna melapor. */
const fail = (error: string, status: number, why = "") => {
  if (why) console.warn(`suara: ${why}`);
  return NextResponse.json({ error }, { status });
};

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Silakan masuk terlebih dahulu.", 401);
  if (!process.env.GEMINI_API_KEY) return fail("Mikrofon belum aktif. Tulis atau dikte lewat keyboard di kolom teks.", 503);

  const form = await req.formData().catch(() => null);
  const file = form?.get("suara");
  if (!(file instanceof File) || file.type !== "audio/wav" || file.size < 1000) return fail("Rekaman tidak terbaca. Coba lagi.", 400, "berkas tidak sah");
  if (file.size > MAX_BYTES) return fail("Rekaman terlalu panjang. Maksimal 1 menit.", 400);

  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const seconds = Math.round((file.size - 44) / 3200) / 10;
  const ask = () => ai.models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts: [{ inlineData: { mimeType: "audio/wav", data } }, { text: "Salin ucapan di rekaman ini." }] }],
    config: {
      systemInstruction:
        "Anda menyalin ucapan Bahasa Indonesia sehari-hari tentang pemasukan dan pengeluaran. Salin apa adanya, jangan meringkas, menerjemahkan, atau menjawab isinya. " +
        "Tulis nominal uang dengan angka dan satuan seperti diucapkan, misalnya '50 ribu', '1,5 juta', '2 juta 500 ribu'. Jangan mengarang nominal yang tidak terdengar. " +
        "Bila pembicara meralat nominal, salin kedua-duanya. Pisahkan transaksi yang berbeda dengan titik. " +
        "Nama yang mungkin disebut: BCA, BNI, BRI, BSI, Mandiri, Sinar Mas, Jago, SeaBank, Allo Bank, GoPay, OVO, DANA, ShopeePay, QRIS, Indomaret, Alfamart, Pertalite, Pertamax.",
      responseMimeType: "application/json",
      responseJsonSchema: HEARD_JSON_SCHEMA,
      temperature: 0,
    },
  });

  try {
    // Model gratis kadang penuh sesaat (503), jadi dicoba sekali lagi.
    const response = await ask().catch(async (e) => {
      if (!(e instanceof ApiError) || e.status < 500) throw e;
      await new Promise((r) => setTimeout(r, 1500));
      return ask();
    });
    let raw: unknown = null;
    try { raw = JSON.parse(response.text ?? ""); } catch { raw = null; }
    const parsed = Heard.safeParse(raw);
    if (!parsed.success) return fail("Ucapan tidak terbaca. Coba lagi.", 422, `jawaban Gemini tidak sesuai format, ${seconds} dtk, ${response.candidates?.[0]?.finishReason ?? "tanpa alasan"}`);
    const text = parsed.data.transcript.trim().slice(0, 2000);
    if (!text) return fail("Rekaman terkirim, tetapi tidak ada ucapan yang dikenali. Putar rekamannya di bawah untuk mengecek.", 422, `tidak ada ucapan, ${seconds} dtk`);
    return NextResponse.json({ text });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    console.error(`suara: Gemini ${error.status}, ${seconds} dtk: ${error.message.slice(0, 300)}`);
    if (error.status === 429) return fail("Kuota gratis pembaca suara sedang habis. Tulis atau dikte lewat keyboard dulu.", 429);
    if (error.status === 401 || error.status === 403 || (error.status === 400 && /api key/i.test(error.message))) return fail("Kunci pembaca suara tidak valid. Periksa GEMINI_API_KEY di Vercel.", 503);
    return fail(`Pembaca suara sedang bermasalah (kode ${error.status}). Coba lagi, atau tulis lewat keyboard.`, 502);
  }
}
