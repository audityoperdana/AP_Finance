import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Enkripsi nomor kartu (AES-256-GCM) dan cookie bertanda tangan. Hanya dipakai di server.
 * Kuncinya diturunkan dari rahasia server; tidak pernah disimpan di database.
 */
const derive = (secret: string, use: "nomor" | "cookie") => Buffer.from(hkdfSync("sha256", secret, "kartu-keluarga", use, 32));

export interface CardNumber { number: string; expiry: string | null; /** Opsional, atas permintaan pemilik. Hanya ada di dalam isi terenkripsi, tidak pernah di kolom lain atau catatan server. */ cvv?: string | null }

/** accountId ikut dikunci (AAD), jadi isi satu kartu tidak bisa dipindah ke kartu lain. */
export function sealCard(secret: string, accountId: string, card: CardNumber): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", derive(secret, "nomor"), iv);
  c.setAAD(Buffer.from(accountId));
  const body = Buffer.concat([c.update(JSON.stringify([card.number, card.expiry, card.cvv ?? null]), "utf8"), c.final()]);
  return ["v1", ...[iv, body, c.getAuthTag()].map((b) => b.toString("base64url"))].join(".");
}

/** null = rusak, milik kartu lain, atau rahasia server sudah diganti. */
export function openCard(secret: string, accountId: string, payload: string): CardNumber | null {
  try {
    const [v, iv, body, tag] = payload.split(".");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", derive(secret, "nomor"), Buffer.from(iv, "base64url"), { authTagLength: 16 });
    d.setAAD(Buffer.from(accountId));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    const [number, expiry, cvv = null] = JSON.parse(Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8"));
    return { number, expiry, cvv };
  } catch {
    return null;
  }
}

export interface Ticket { user: string; use: "buka" | "daftar" | "sandi"; challenge?: string }

export function signTicket(secret: string, t: Ticket, seconds: number, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ ...t, exp: now + seconds * 1000 })).toString("base64url");
  return `${body}.${createHmac("sha256", derive(secret, "cookie")).update(body).digest("base64url")}`;
}

export function readTicket(secret: string, raw: string | undefined, user: string, use: Ticket["use"], now = Date.now()): Ticket | null {
  const [body, mac] = (raw ?? "").split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", derive(secret, "cookie")).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const t = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Ticket & { exp: number };
  return t.user === user && t.use === use && t.exp > now ? t : null;
}
