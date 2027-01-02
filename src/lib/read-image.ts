import { NextResponse, type NextRequest } from "next/server";
import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

// Membaca satu gambar dengan Gemini. Kunci API hanya ada di server (GEMINI_API_KEY di Vercel),
// tidak pernah dikirim ke peramban. Gambar tidak disimpan: hanya dibaca lalu dibuang.

// Model gratis Gemini (Google AI Studio). Bisa diganti lewat GEMINI_MODEL tanpa ubah kode.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Periksa sesi dan gambarnya, baca sesuai skema, lalu serahkan ke `reply`. Semua kegagalan dijawab dengan kalimat untuk pengguna. */
export async function readImage<S extends z.ZodType>(req: NextRequest, schema: S, ask: {
  instruction: string; unreadable: string;
  prompt: (supabase: Awaited<ReturnType<typeof createClient>>) => string | Promise<string>;
  reply: (out: z.output<S>) => NextResponse;
}): Promise<NextResponse> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Silakan masuk terlebih dahulu.", 401);
  if (!process.env.GEMINI_API_KEY) return fail("Pindai gambar belum aktif. Admin bisa menyalakannya dengan menambahkan kunci AI di pengaturan Vercel.", 503);

  const form = await req.formData().catch(() => null);
  const file = form?.get("gambar");
  if (!(file instanceof File)) return fail("Pilih gambar struk atau tangkapan layar.", 400);
  if (!(TYPES as readonly string[]).includes(file.type)) return fail("Format gambar harus JPG, PNG, WEBP, atau GIF.", 400);
  if (file.size > MAX_BYTES) return fail("Ukuran gambar maksimal 5 MB.", 400);

  const text = await ask.prompt(supabase);
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema); // tanpa kunci $schema yang tidak diperlukan Gemini
  void _ignored;
  try {
    const response = await new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }).models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: file.type, data } }, { text }] }],
      config: { systemInstruction: ask.instruction, responseMimeType: "application/json", responseJsonSchema: json, temperature: 0 },
    });
    let raw: unknown = null;
    try { raw = JSON.parse(response.text ?? ""); } catch { raw = null; }
    const parsed = schema.safeParse(raw);
    return parsed.success ? ask.reply(parsed.data) : fail(ask.unreadable, 422);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 429) return fail("Kuota gratis pemindai hari ini habis atau sedang sibuk. Coba lagi nanti.", 429);
    if (error.status === 401 || error.status === 403 || (error.status === 400 && /api key/i.test(error.message))) return fail("Kunci pemindai tidak valid. Periksa GEMINI_API_KEY di Vercel.", 503);
    if (error.status === 400) return fail("Gambar tidak bisa diproses. Coba gambar lain.", 400);
    return fail("Pemindai sedang bermasalah. Coba lagi nanti.", 502);
  }
}
