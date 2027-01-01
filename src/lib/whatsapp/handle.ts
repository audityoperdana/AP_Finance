import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, rupiah } from "@/lib/format";
import { matchCategory, parseLine, type Draft, type LineResult, type NamedAccount, type NamedCategory } from "./parse";

export interface IncomingMessage {
  id: string;
  waId: string | null; // nomor telepon; kosong bila pengirim memakai username WhatsApp
  waUserId: string | null; // ID pengguna WhatsApp (BSUID)
  timestamp: number; // detik
  text: string | null; // null = bukan pesan teks
}

type Db = ReturnType<typeof createAdminClient>;
type SavedDraft = Omit<Draft, "account_id"> & { account_id: string; client_request_id: string };
type Pending = { drafts: SavedDraft[]; options: string[] };
interface Link { user_id: string; wa_id: string | null; wa_user_id: string | null; default_account_id: string | null; pending: Pending | null }
interface Txn { id: string; type: "income" | "expense"; amount: number; occurred_on: string; description: string | null; category_id: string; account_id: string }

const HELP =
  "Tulis saja transaksinya, misalnya:\n• bayar bensin 300rb\n• makan siang 45rb kemarin\n• belanja sayur 120rb pakai BCA\n• gaji 8jt\n\n" +
  "Beberapa transaksi sekaligus: satu per baris.\nKetik *akun* untuk melihat akun yang bisa disebut.\nSalah catat? Balas *batal* untuk membatalkan catatan terakhir.";
const NOT_LINKED = "Nomor ini belum terhubung ke aplikasi keuangan. Buka aplikasi, masuk ke Pengaturan, lalu pilih Hubungkan WhatsApp.";
const MAX_LINES = 20;

const dateIn = (seconds: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(seconds * 1000));

/** UUID tetap dari id pesan + nomor baris: pesan yang dikirim ulang Meta tidak pernah tercatat dua kali. */
function requestId(messageId: string, line: number): string {
  const h = createHash("sha256").update(`${messageId}:${line}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

async function findLink(db: Db, msg: IncomingMessage): Promise<Link | null> {
  const cols = "user_id, wa_id, wa_user_id, default_account_id, pending";
  const by = async (col: "wa_id" | "wa_user_id", value: string | null) =>
    value ? (must(await db.from("whatsapp_links").select(cols).eq(col, value).maybeSingle()) as Link | null) : null;

  const link = (await by("wa_user_id", msg.waUserId)) ?? (await by("wa_id", msg.waId));
  if (!link) return null;
  // Nomor sama tetapi ID pengguna berbeda: nomor bisa sudah berpindah tangan, jadi harus dihubungkan ulang.
  if (link.wa_user_id && msg.waUserId && link.wa_user_id !== msg.waUserId) return null;
  if (msg.waUserId && !link.wa_user_id) must(await db.from("whatsapp_links").update({ wa_user_id: msg.waUserId }).eq("user_id", link.user_id));
  return link;
}

/** Proses satu pesan dan kembalikan teks balasannya. */
export async function handleMessage(msg: IncomingMessage): Promise<string> {
  const db = createAdminClient();
  const text = msg.text?.trim() ?? "";

  const claim = async (code: string) => {
    const userId = must(await db.rpc("wa_claim_code", { p_code: code, p_wa_id: msg.waId, p_wa_user_id: msg.waUserId }));
    return userId ? `✅ WhatsApp terhubung.\n\n${HELP}` : "Kode salah atau sudah kedaluwarsa. Buat kode baru di Pengaturan aplikasi.";
  };

  const code = text.match(/^hubungkan\s+([a-z0-9]{8})$/i);
  if (code) return claim(code[1]);

  const link = await findLink(db, msg);
  if (!link) {
    // Banyak orang menyalin kodenya saja. Hanya untuk nomor yang belum terhubung, supaya chat transaksi tidak terbaca sebagai kode.
    return /^[A-HJ-NP-Z2-9]{8}$/i.test(text) ? claim(text) : NOT_LINKED;
  }
  if (msg.text === null) return "Baru bisa membaca pesan teks. Untuk foto struk, pakai Pindai struk di aplikasi.";
  if (!text || /^(bantuan|help|menu|halo|hai|hi|p)$/i.test(text)) return HELP;

  const member = must(await db.from("family_members").select("family_id").eq("user_id", link.user_id).maybeSingle());
  if (!member) return "Akun Anda belum tergabung dalam keluarga di aplikasi.";
  const familyId = member.family_id as string;

  const [categories, accounts] = await Promise.all([
    db.from("categories").select("id, kind, name").eq("family_id", familyId).is("archived_at", null).order("sort_order").then(must) as Promise<NamedCategory[]>,
    db.from("accounts").select("id, name, kind, owner_user_id").eq("family_id", familyId).is("archived_at", null).then(must) as Promise<NamedAccount[]>,
  ]);
  const ctx: Context = { db, link, familyId, categories, accounts };

  if (/^(batal|batalkan|undo|hapus)$/i.test(text)) return cancelLast(ctx);

  if (/^(akun|rekening|daftar akun)$/i.test(text)) return accountList(accounts);

  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const results = lines.slice(0, MAX_LINES).map((l) => parseLine(l, { today: dateIn(msg.timestamp), categories, accounts, userId: link.user_id }));

  // Jawaban untuk pertanyaan kategori: satu baris tanpa nominal
  if (link.pending?.drafts.length && lines.length === 1 && !results[0].ok && results[0].reason === "no_amount") return answerCategory(ctx, link.pending, text);

  const ready: SavedDraft[] = [];
  const asking: SavedDraft[] = [];
  const problems: string[] = [];
  const defaultAccount = accounts.find((a) => a.id === link.default_account_id)?.id ?? (accounts.length === 1 ? accounts[0].id : null);
  for (const [i, r] of results.entries()) {
    if (!r.ok) { problems.push(problem(r, accounts)); continue; }
    const accountId = r.draft.account_id ?? defaultAccount;
    if (!accountId) return "Pilih dulu akun bawaan di Pengaturan aplikasi, bagian WhatsApp. Belum ada yang dicatat.";
    const draft: SavedDraft = { ...r.draft, account_id: accountId, client_request_id: requestId(msg.id, i) };
    draft.category_id ??= await categoryFromHistory(ctx, draft);
    (draft.category_id ? ready : asking).push(draft);
  }
  if (lines.length > MAX_LINES) problems.push(`Hanya ${MAX_LINES} baris pertama yang dibaca. Kirim sisanya di pesan berikutnya.`);

  const parts: string[] = [];
  if (ready.length) parts.push(await record(ctx, ready));
  if (problems.length) parts.push(problems.join("\n"));
  if (asking.length) parts.push(await ask(ctx, [...(link.pending?.drafts ?? []), ...asking]));
  return parts.join("\n\n");
}

interface Context { db: Db; link: Link; familyId: string; categories: NamedCategory[]; accounts: NamedAccount[] }

const accountList = (accounts: NamedAccount[]) =>
  `Akun yang bisa disebut:\n${accounts.map((a) => `• ${a.name}`).join("\n")}\n\nContoh: bayar bensin 300rb pakai ${accounts[0]?.name ?? "BCA"}. Akun baru ditambahkan di Pengaturan aplikasi.`;

function problem(r: Extract<LineResult, { ok: false }>, accounts: NamedAccount[]): string {
  const quoted = `"${r.text.slice(0, 80)}"`;
  if (r.reason === "no_account") return `❓ ${quoted} belum dicatat: akun ${r.asked} belum ada di aplikasi.\n\n${accountList(accounts)}`;
  if (r.reason === "many_accounts") return `❓ ${quoted} belum dicatat: ada beberapa akun untuk ${r.asked}. Kirim ulang dengan nama lengkapnya:\n${r.options.map((a) => `• ${a.name}`).join("\n")}`;
  return PROBLEM[r.reason](r.text);
}

const PROBLEM: Record<"no_amount" | "many_amounts" | "transfer" | "bad_date", (t: string) => string> = {
  no_amount: (t) => `❓ "${t.slice(0, 80)}": nominalnya belum ada. Contoh: bayar bensin 300rb`,
  many_amounts: (t) => `❓ "${t.slice(0, 80)}": ada lebih dari satu nominal. Tulis satu transaksi per baris.`,
  transfer: (t) => `↔️ "${t.slice(0, 80)}": pindah uang antar akun dan bayar kartu kredit dicatat di aplikasi (jenis Transfer), supaya tidak terhitung sebagai pengeluaran.`,
  bad_date: (t) => `❓ "${t.slice(0, 80)}": tanggalnya tidak valid atau di masa depan.`,
};

/** Keterangan yang sama pernah dicatat? Pakai kategori terakhirnya. */
async function categoryFromHistory({ db, familyId, categories }: Context, d: SavedDraft): Promise<string | null> {
  const pattern = d.description.replace(/[\\%_]/g, "\\$&");
  const rows = must(
    await db.from("transactions").select("category_id").eq("family_id", familyId).eq("status", "confirmed").eq("type", d.type)
      .ilike("description", pattern).order("created_at", { ascending: false }).limit(1),
  );
  const id = rows?.[0]?.category_id as string | undefined;
  return id && categories.some((c) => c.id === id) ? id : null;
}

function describe({ categories, accounts }: Context, t: Txn): string {
  const cat = categories.find((c) => c.id === t.category_id)?.name ?? "";
  const acc = accounts.find((a) => a.id === t.account_id)?.name ?? "";
  return `${t.type === "income" ? "Pemasukan" : "Pengeluaran"} *${rupiah(t.amount)}*\n${t.description ?? ""}\n${cat} · ${acc} · ${formatDate(t.occurred_on)}`;
}

async function record(ctx: Context, drafts: SavedDraft[]): Promise<string> {
  const { db, link, familyId } = ctx;
  const saved = must(await db.rpc("wa_record", { p_user_id: link.user_id, p_rows: drafts })) as Txn[];
  let twins = 0;
  for (const t of saved) {
    const same = must(
      await db.from("transactions").select("id").eq("family_id", familyId).eq("status", "confirmed").eq("type", t.type)
        .eq("account_id", t.account_id).eq("amount", t.amount).eq("occurred_on", t.occurred_on).neq("id", t.id).limit(1),
    );
    if (same?.length) twins++;
  }
  const warning = twins ? "\n\n⚠️ Ada transaksi lain dengan nominal, tanggal, dan akun yang sama. Balas *batal* kalau ini dobel." : "";
  return `✅ Tercatat${saved.length > 1 ? ` ${saved.length} transaksi` : ""}\n${saved.map((t) => describe(ctx, t)).join("\n\n")}${warning}`;
}

/** Simpan yang belum berkategori, lalu tanyakan yang pertama. */
async function ask({ db, link, familyId, categories }: Context, drafts: SavedDraft[]): Promise<string> {
  const d = drafts[0];
  const usable = categories.filter((c) => c.kind === d.type);
  const recent = must(
    await db.from("transactions").select("category_id").eq("family_id", familyId).eq("status", "confirmed").eq("type", d.type)
      .order("created_at", { ascending: false }).limit(200),
  ) as { category_id: string }[];
  const count = new Map<string, number>();
  for (const r of recent) count.set(r.category_id, (count.get(r.category_id) ?? 0) + 1);
  const options = [...usable].sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0)).slice(0, 8);
  const pending: Pending = { drafts, options: options.map((c) => c.id) };
  must(await db.from("whatsapp_links").update({ pending }).eq("user_id", link.user_id));
  return (
    `Masuk kategori apa: ${d.description}, ${rupiah(d.amount)}?\n` +
    `${options.map((c, i) => `${i + 1}. ${c.name}`).join("\n")}\n\nBalas nomor atau nama kategori lain. Balas *batal* untuk tidak mencatatnya.`
  );
}

async function answerCategory(ctx: Context, pending: Pending, text: string): Promise<string> {
  const { db, link, categories } = ctx;
  const [first, ...rest] = pending.drafts;
  const usable = categories.filter((c) => c.kind === first.type);
  const chosen = /^\d+$/.test(text) ? usable.find((c) => c.id === pending.options[Number(text) - 1]) : matchCategory(text, usable);
  if (!chosen) return `Kategori "${text.slice(0, 60)}" tidak ditemukan. Balas nomor dari daftar, nama kategori yang ada di aplikasi, atau *batal*.`;
  const done = await record(ctx, [{ ...first, category_id: chosen.id }]);
  if (rest.length) return `${done}\n\n${await ask(ctx, rest)}`;
  must(await db.from("whatsapp_links").update({ pending: null }).eq("user_id", link.user_id));
  return done;
}

async function cancelLast(ctx: Context): Promise<string> {
  const { db, link } = ctx;
  if (link.pending?.drafts.length) {
    const [first, ...rest] = link.pending.drafts;
    const skipped = `${first.description} (${rupiah(first.amount)}) tidak dicatat.`;
    if (rest.length) return `${skipped}\n\n${await ask(ctx, rest)}`;
    must(await db.from("whatsapp_links").update({ pending: null }).eq("user_id", link.user_id));
    return skipped;
  }
  const cancelled = must(await db.rpc("wa_cancel_last", { p_user_id: link.user_id })) as Txn[];
  if (!cancelled.length) return "Tidak ada catatan WhatsApp terakhir yang bisa dibatalkan. Transaksi lain bisa diubah di aplikasi.";
  return `↩️ Dibatalkan\n${cancelled.map((t) => describe(ctx, t)).join("\n\n")}`;
}
