import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { whatsappConfig } from "@/lib/whatsapp/config";
import { handleMessage, type IncomingMessage } from "@/lib/whatsapp/handle";

// Webhook WhatsApp Cloud API (Meta).
export const runtime = "nodejs";
export const maxDuration = 30;

const GRAPH = "https://graph.facebook.com/v25.0";

const Payload = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({
      value: z.object({
        metadata: z.object({ phone_number_id: z.string() }).optional(),
        messages: z.array(z.object({
          id: z.string(),
          from: z.string().optional(),
          from_user_id: z.string().optional(),
          timestamp: z.coerce.number(),
          type: z.string(),
          text: z.object({ body: z.string() }).optional(),
        })).optional(),
      }),
    })),
  })),
});

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Verifikasi alamat webhook saat didaftarkan di dasbor Meta. */
export async function GET(req: NextRequest) {
  const cfg = whatsappConfig();
  const q = req.nextUrl.searchParams;
  if (!cfg) return new NextResponse("WhatsApp belum dikonfigurasi", { status: 503 });
  if (q.get("hub.mode") !== "subscribe" || !safeEqual(q.get("hub.verify_token") ?? "", cfg.verifyToken)) return new NextResponse("Token verifikasi salah", { status: 403 });
  return new NextResponse(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}

export async function POST(req: NextRequest) {
  const cfg = whatsappConfig();
  if (!cfg) return new NextResponse(null, { status: 503 });

  const raw = Buffer.from(await req.arrayBuffer());
  const expected = `sha256=${createHmac("sha256", cfg.appSecret).update(raw).digest("hex")}`;
  if (!safeEqual(req.headers.get("x-hub-signature-256") ?? "", expected)) return new NextResponse(null, { status: 401 });

  let body: unknown = null;
  try { body = JSON.parse(raw.toString("utf8")); } catch { /* ditangani di bawah */ }
  const parsed = Payload.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: true }); // jenis notifikasi lain: abaikan, jangan minta kirim ulang

  const db = createAdminClient();
  let failed = false;
  for (const { value } of parsed.data.entry.flatMap((e) => e.changes)) {
    if (value.metadata?.phone_number_id !== cfg.phoneNumberId) continue;
    for (const m of value.messages ?? []) {
      if (["reaction", "system", "unsupported"].includes(m.type)) continue;
      const msg: IncomingMessage = { id: m.id, waId: m.from ?? null, waUserId: m.from_user_id ?? null, timestamp: m.timestamp, text: m.type === "text" ? m.text?.body ?? "" : null };
      if (!msg.waId && !msg.waUserId) continue;

      const { error } = await db.from("whatsapp_events").insert({ message_id: m.id });
      if (error?.code === "23505") continue; // sudah diproses
      try {
        if (error) throw new Error(error.message);
        const reply = await handleMessage(msg);
        await send(cfg, msg, reply);
      } catch (e) {
        // Lepas penandanya supaya kiriman ulang dari Meta diproses lagi (transaksi tetap tidak bisa dobel).
        console.error("whatsapp: gagal memproses pesan", e instanceof Error ? e.message : "");
        await db.from("whatsapp_events").delete().eq("message_id", m.id);
        failed = true;
      }
    }
  }
  return NextResponse.json({ ok: !failed }, { status: failed ? 500 : 200 });
}

/** Kirim balasan. Kegagalan hanya dicatat di log: transaksinya sudah tersimpan. */
async function send(cfg: { phoneNumberId: string; accessToken: string }, msg: IncomingMessage, body: string) {
  try {
    const res = await fetch(`${GRAPH}/${cfg.phoneNumberId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        ...(msg.waId ? { to: msg.waId } : { recipient: msg.waUserId }),
        type: "text",
        text: { body: body.slice(0, 4096) },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("whatsapp: balasan ditolak Meta", res.status, (await res.text()).slice(0, 500));
  } catch (e) {
    console.error("whatsapp: balasan gagal dikirim", e instanceof Error ? e.message : "");
  }
}
