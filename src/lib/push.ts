import "server-only";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

/** Alamat push berasal dari peramban pengguna, jadi server hanya mau menghubungi layanan push yang dikenal. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
export function isPushEndpoint(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

export interface PushKeys { publicKey: string; privateKey: string }

/** Kunci pengirim dibuat sekali oleh server dan disimpan di tabel yang hanya bisa dibaca server. */
export async function pushKeys(): Promise<PushKeys | null> {
  if (!process.env.SUPABASE_SECRET_KEY) return null;
  const db = createAdminClient();
  const read = async () => (await db.from("push_keys").select("public_key, private_key").maybeSingle()).data;
  let row = await read();
  if (!row) {
    const fresh = webpush.generateVAPIDKeys();
    // Bila dua permintaan datang bersamaan, yang pertama menang dan keduanya membaca kunci yang sama.
    await db.from("push_keys").upsert({ id: true, public_key: fresh.publicKey, private_key: fresh.privateKey }, { onConflict: "id", ignoreDuplicates: true });
    row = await read();
  }
  return row ? { publicKey: row.public_key, privateKey: row.private_key } : null;
}

export interface PushTarget { endpoint: string; p256dh: string; auth: string }
export interface PushMessage { title: string; body: string; url: string; tag: string }

/** "gone" = izin sudah dicabut di perangkat itu, alamatnya boleh dihapus. */
export async function sendPush(keys: PushKeys, to: PushTarget, message: PushMessage): Promise<"sent" | "gone" | "failed"> {
  if (!isPushEndpoint(to.endpoint)) return "gone";
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  try {
    await webpush.sendNotification({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, JSON.stringify(message), {
      vapidDetails: { subject: site.startsWith("https://") ? site : "https://ap-finance-tau.vercel.app", ...keys },
      TTL: 60 * 60 * 24,
      urgency: "high", // tanpa ini ponsel boleh menundanya demi baterai
      timeout: 10_000,
    });
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("pengingat: gagal mengirim", status ?? (e as Error).message);
    return "failed";
  }
}
