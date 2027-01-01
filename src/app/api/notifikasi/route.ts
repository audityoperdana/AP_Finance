import { createHash } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { rupiah, todayJakarta } from "@/lib/format";
import { pushKeys, sendPush, type PushTarget } from "@/lib/push";
import { guessAccount, guessCategory, readNotification, sourceName, type NotifAccount, type Notification } from "@/lib/notifikasi/parse";
import type { NamedCategory } from "@/lib/whatsapp/parse";

// Penerima notifikasi dari Shortcuts (iPhone, JSON) dan MacroDroid (Android, teks per baris).
export const runtime = "nodejs";

const MAX_BYTES = 8_000;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const text = z.preprocess((v) => (v == null ? "" : String(v)), z.string());
const Body = z.object({ app: text, title: text, body: text });

const reply = (hasil: string, status = 200) => NextResponse.json({ hasil }, { status });

/** JSON dari Shortcuts, atau teks: baris 1 aplikasi, baris 2 judul, sisanya isi (MacroDroid tidak meng-escape JSON). */
function read(raw: string, contentType: string): Notification | null {
  if (contentType.includes("json")) {
    // Nama kolom diketik orang di Shortcuts, jadi "App" dan "app " dianggap sama dengan "app".
    try { return Body.parse(Object.fromEntries(Object.entries(JSON.parse(raw) as object).map(([k, v]) => [k.trim().toLowerCase(), v]))); } catch { return null; }
  }
  const [app = "", title = "", ...rest] = raw.split(/\r?\n/);
  return { app: app.trim(), title: title.trim(), body: rest.join("\n").trim() };
}

function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export async function POST(req: NextRequest) {
  if (!process.env.SUPABASE_SECRET_KEY) return reply("belum_disiapkan", 503);
  const key = req.headers.get("authorization")?.match(/^Bearer\s+(kk_[0-9a-f]{48})\s*$/i)?.[1];
  if (!key) return reply("kunci_salah", 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return reply("terlalu_panjang", 413);
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return reply("terlalu_panjang", 413);

  const db = createAdminClient();
  try {
    const owner = must(await db.from("notification_keys").update({ last_seen_at: new Date().toISOString() }).eq("key_hash", sha(key.toLowerCase())).select("user_id").maybeSingle());
    if (!owner) return reply("kunci_salah", 401);
    const userId = owner.user_id as string;

    const n = read(raw, req.headers.get("content-type") ?? "");
    if (!n) return reply("format_salah", 400);
    if (!n.title && !n.body) return reply("tersambung"); // Shortcut dijalankan manual untuk uji coba

    const member = must(await db.from("family_members").select("family_id").eq("user_id", userId).maybeSingle());
    if (!member) return reply("bukan_anggota", 403);
    const familyId = member.family_id as string;
    const [accounts, members] = await Promise.all([
      db.from("accounts").select("id, name, kind, owner_user_id").eq("family_id", familyId).is("archived_at", null).then(must) as Promise<NotifAccount[]>,
      db.from("family_members").select("display_name").eq("family_id", familyId).then(must) as Promise<{ display_name: string }[]>,
    ]);

    const r = readNotification(n, [...accounts.map((a) => a.name), ...members.map((m) => m.display_name)]);
    if (!r.ok) return reply("diabaikan"); // promo, OTP, transaksi gagal: tidak disimpan sama sekali

    const source = sourceName(n, r.card);
    const known = must(await db.from("notification_sources").select("account_id").eq("user_id", userId).eq("source", source).maybeSingle());
    const accountId = accounts.find((a) => a.id === known?.account_id)?.id ?? guessAccount(source, r.card, accounts, userId);

    const categories = must(await db.from("categories").select("id, kind, name").eq("family_id", familyId).is("archived_at", null)) as NamedCategory[];
    const pattern = r.description.replace(/[\\%_]/g, "\\$&");
    const history = must(
      await db.from("transactions").select("category_id").eq("family_id", familyId).eq("status", "confirmed").eq("type", r.type)
        .ilike("description", pattern).order("created_at", { ascending: false }).limit(10),
    ) as { category_id: string }[];
    const usable = categories.filter((c) => c.name !== "Belum dikategorikan");
    const categoryId = history.find((h) => usable.some((c) => c.id === h.category_id))?.category_id ?? guessCategory(r.description, r.type, usable);

    const hash = sha(`${n.app}\n${n.title}\n${n.body}`);
    const status = must(await db.rpc("notif_save", {
      p_user_id: userId,
      p_hash: hash,
      p_source: source,
      p_body: [n.title, n.body].filter(Boolean).join("\n"),
      p_row: { type: r.type, amount: r.amount, occurred_on: todayJakarta(), description: r.description, account_id: accountId, category_id: categoryId },
      p_reason: r.reason ?? (accountId ? null : "account"),
    })) as string;
    if (status === "pending") {
      const detail = [r.description, accounts.find((a) => a.id === accountId)?.name ?? source].join(" · ");
      after(() => askOnPhone(db, userId, hash, `Catat ${rupiah(r.amount)}?`, detail));
    }
    return reply({ recorded: "tercatat", pending: "perlu_dicek", dismissed: "sudah_ada", repeat: "sudah_ada" }[status] ?? status);
  } catch (e) {
    console.error("notifikasi: gagal memproses", e instanceof Error ? e.message : "");
    return reply("gagal", 500);
  }
}

/** Anggota yang memilih "Tanya dulu" mendapat notifikasi yang membuka transaksinya langsung. Gagal kirim tidak apa-apa: tetap menunggu di aplikasi. */
async function askOnPhone(db: ReturnType<typeof createAdminClient>, userId: string, hash: string, title: string, body: string) {
  try {
    const { data: key } = await db.from("notification_keys").select("confirm_first").eq("user_id", userId).maybeSingle();
    if (!key?.confirm_first) return;
    const [keys, item, devices] = await Promise.all([
      pushKeys(),
      db.from("notification_inbox").select("id").eq("user_id", userId).eq("text_hash", hash).eq("status", "pending").order("created_at", { ascending: false }).limit(1).then(must),
      db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId).then(must) as Promise<PushTarget[]>,
    ]);
    const id = item?.[0]?.id;
    if (!keys || !id) return;
    const results = await Promise.all(devices.map((d) => sendPush(keys, d, { title, body, url: `/otomatis?cek=${id}`, tag: `notif:${id}` })));
    const gone = devices.filter((_, i) => results[i] === "gone").map((d) => d.endpoint);
    if (gone.length) await db.from("push_subscriptions").delete().in("endpoint", gone);
  } catch (e) {
    console.error("notifikasi: gagal menanyakan", e instanceof Error ? e.message : "");
  }
}
