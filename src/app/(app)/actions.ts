"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { formatDate, rupiah, todayJakarta } from "@/lib/format";
import { getAccounts, getCategories } from "@/lib/queries";
import { PHOTO_THEME } from "@/lib/brands";
import { readSpoken, type SpokenEntry } from "@/lib/suara/parse";
import { isPushEndpoint, pushKeys, sendPush } from "@/lib/push";

export type ActionResult = {
  ok?: boolean;
  error?: string;
  duplicates?: { id: string; label: string }[];
  message?: string;
  savedId?: string;
} | undefined;

const MAX_AMOUNT = 999_999_999_999;
const amountSchema = z.coerce.number().int("Nominal harus bilangan bulat").positive("Nominal harus lebih dari 0").max(MAX_AMOUNT, "Nominal terlalu besar");
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid");
const optUuid = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().uuid().nullable());
const optText = (max: number) => z.preprocess((v) => (typeof v === "string" ? v.trim() || null : null), z.string().max(max).nullable());

const txnSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amount: amountSchema,
    occurred_on: dateSchema,
    account_id: z.string().uuid("Pilih akun"),
    to_account_id: optUuid,
    category_id: optUuid,
    payment_method: z.preprocess((v) => (v === "" || v == null ? null : v), z.enum(["cash", "debit", "credit_card", "transfer", "e_wallet", "qris", "other"]).nullable()),
    description: optText(280),
    paid_by: optUuid,
  })
  .superRefine((v, ctx) => {
    if (v.type === "transfer") {
      if (!v.to_account_id) ctx.addIssue({ code: "custom", message: "Pilih akun tujuan transfer", path: ["to_account_id"] });
      if (v.to_account_id === v.account_id) ctx.addIssue({ code: "custom", message: "Akun asal dan tujuan tidak boleh sama", path: ["to_account_id"] });
    } else if (!v.category_id) {
      ctx.addIssue({ code: "custom", message: "Pilih kategori", path: ["category_id"] });
    }
  });

function readTxn(formData: FormData) {
  const raw = Object.fromEntries(formData.entries());
  const parsed = txnSchema.safeParse({ ...raw, amount: String(raw.amount ?? "").replace(/[^\d]/g, "") });
  if (!parsed.success) return { error: parsed.error.issues[0].message } as const;
  const v = parsed.data;
  return {
    data: {
      ...v,
      to_account_id: v.type === "transfer" ? v.to_account_id : null,
      category_id: v.type === "transfer" ? null : v.category_id,
    },
  } as const;
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

export async function createTransaction(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const read = readTxn(formData);
  if ("error" in read) return { error: read.error };
  const requestId = z.string().uuid().safeParse(formData.get("client_request_id"));
  if (!requestId.success) return { error: "Formulir kedaluwarsa, muat ulang halaman." };

  const supabase = await createClient();

  // Peringatan duplikat: nominal, tanggal, akun, dan jenis sama.
  if (formData.get("confirm_duplicate") !== "1") {
    const { data: dups } = await supabase
      .from("transactions")
      .select("id, amount, occurred_on, description, created_by")
      .eq("family_id", session.familyId)
      .eq("status", "confirmed")
      .eq("type", read.data.type)
      .eq("account_id", read.data.account_id)
      .eq("amount", read.data.amount)
      .eq("occurred_on", read.data.occurred_on)
      .limit(3);
    if (dups && dups.length > 0) {
      return {
        duplicates: dups.map((d) => ({ id: d.id, label: `${rupiah(d.amount)} · ${formatDate(d.occurred_on)}${d.description ? ` · ${d.description}` : ""}` })),
      };
    }
  }

  const { data, error } = await supabase
    .from("transactions")
    .insert({ ...read.data, family_id: session.familyId, client_request_id: requestId.data, paid_by: read.data.paid_by ?? session.userId })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return { ok: true }; // kiriman ganda dari tombol yang sama: sudah tersimpan
    return { error: error.message };
  }
  revalidateAll();
  return { ok: true, savedId: data.id };
}

const batchSchema = z.object({
  occurred_on: dateSchema,
  account_id: z.string().uuid("Pilih akun"),
  entries: z
    .array(
      z.object({
        client_request_id: z.string().uuid(),
        type: z.enum(["income", "expense"]),
        amount: amountSchema,
        category_id: z.string().uuid("Pilih kategori untuk setiap baris"),
        description: optText(280),
      }),
    )
    .min(1, "Tambahkan minimal satu baris")
    .max(50, "Maksimal 50 baris sekaligus"),
});

/** Simpan beberapa pemasukan/pengeluaran sekaligus (satu tanggal & akun). Aman dikirim ulang. */
export async function createTransactionsBatch(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  let payload: unknown;
  try {
    payload = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "Data tidak valid" };
  }
  const parsed = batchSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { occurred_on, account_id, entries } = parsed.data;
  const supabase = await createClient();
  const rows = entries.map((e) => ({
    ...e,
    occurred_on,
    account_id,
    to_account_id: null,
    family_id: session.familyId,
    paid_by: session.userId,
  }));
  // ignoreDuplicates: baris yang sudah tersimpan (kirim ganda) dilewati, bukan digandakan
  const { data, error } = await supabase.from("transactions").upsert(rows, { onConflict: "family_id,client_request_id", ignoreDuplicates: true }).select("id");
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true, message: `${data?.length ?? entries.length} transaksi tersimpan.` };
}

// ------------------------------------------------------------------ Catat dengan suara

/** Baca teks ucapan menjadi daftar transaksi untuk dicek. Belum menyimpan apa pun. */
export async function readSpokenText(text: string): Promise<{ entries?: SpokenEntry[]; error?: string }> {
  const session = await getSession();
  const parsed = z.string().trim().min(1).max(2000).safeParse(text);
  if (!parsed.success) return { error: "Ucapkan atau tulis transaksinya dulu, maksimal 2.000 huruf." };
  const [accounts, categories] = await Promise.all([getAccounts(), getCategories()]);
  const usable = categories.filter((c) => !c.archived_at);
  const entries = readSpoken(parsed.data, { today: todayJakarta(), userId: session.userId, categories: usable, accounts: accounts.filter((a) => !a.archived_at) });
  const supabase = await createClient();
  // Keterangan yang sama pernah dicatat? Pakai kategori terakhirnya.
  await Promise.all(entries.filter((e) => !e.category_id).map(async (e) => {
    const { data } = await supabase.from("transactions").select("category_id").eq("family_id", session.familyId).eq("status", "confirmed").eq("type", e.type)
      .ilike("description", e.description.replace(/[\\%_]/g, "\\$&")).order("created_at", { ascending: false }).limit(1);
    const id = data?.[0]?.category_id as string | undefined;
    if (id && usable.some((c) => c.id === id && c.kind === e.type)) e.category_id = id;
  }));
  return { entries };
}

const spokenSchema = z.array(z.object({
  client_request_id: z.string().uuid(),
  type: z.enum(["income", "expense"]),
  amount: amountSchema,
  occurred_on: dateSchema.refine((d) => d <= todayJakarta(), "Tanggal tidak boleh di masa depan"),
  account_id: z.string().uuid("Pilih akun"),
  category_id: z.string().uuid("Pilih kategori untuk setiap transaksi"),
  description: optText(280),
})).min(1, "Belum ada yang bisa disimpan").max(20, "Maksimal 20 transaksi sekaligus");

/** Simpan hasil ucapan yang sudah dicek. twins = id baris yang mirip transaksi lama; kirim lagi dengan allowTwins untuk tetap menyimpan. */
export async function saveSpoken(entries: unknown, allowTwins: boolean): Promise<{ saved?: number; twins?: string[]; error?: string }> {
  const session = await getSession();
  const parsed = spokenSchema.safeParse(entries);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  if (allowTwins !== true) {
    const same = await Promise.all(parsed.data.map((e) => supabase.from("transactions").select("id").eq("family_id", session.familyId).eq("status", "confirmed")
      .eq("type", e.type).eq("account_id", e.account_id).eq("amount", e.amount).eq("occurred_on", e.occurred_on).neq("client_request_id", e.client_request_id).limit(1)));
    const twins = parsed.data.filter((_, i) => same[i].data?.length).map((e) => e.client_request_id);
    if (twins.length) return { twins };
  }
  const rows = parsed.data.map((e) => ({ ...e, to_account_id: null, family_id: session.familyId, paid_by: session.userId }));
  const { error } = await supabase.from("transactions").upsert(rows, { onConflict: "family_id,client_request_id", ignoreDuplicates: true });
  if (error) return { error: error.message };
  revalidateAll();
  return { saved: rows.length };
}

export async function updateTransaction(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await getSession();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Transaksi tidak ditemukan" };
  const read = readTxn(formData);
  if ("error" in read) return { error: read.error };
  const supabase = await createClient();
  const { error } = await supabase.from("transactions").update(read.data).eq("id", id.data);
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true, savedId: id.data };
}

export async function setTransactionStatus(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await getSession();
  const id = z.string().uuid().safeParse(formData.get("id"));
  const status = z.enum(["confirmed", "cancelled"]).safeParse(formData.get("status"));
  if (!id.success || !status.success) return { error: "Permintaan tidak valid" };
  const reason = optText(200).parse(formData.get("cancel_reason"));
  const supabase = await createClient();
  const { error } = await supabase
    .from("transactions")
    .update(status.data === "cancelled" ? { status: "cancelled", cancel_reason: reason ?? "Dibatalkan" } : { status: "confirmed" })
    .eq("id", id.data);
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true };
}

// ---------------------------------------------------------------- Akun
const accountSchema = z.object({
  name: z.string().trim().min(1, "Nama akun wajib diisi").max(60),
  kind: z.enum(["cash", "bank", "e_wallet", "savings", "credit_card", "loan"]),
  opening_balance: z.coerce.number().int().min(0).max(MAX_AMOUNT),
  opening_date: dateSchema,
  credit_limit: z.preprocess((v) => (v === "" || v == null ? null : String(v).replace(/[^\d]/g, "")), z.coerce.number().int().min(0).max(MAX_AMOUNT).nullable()),
  owner_user_id: optUuid,
});

const optSlug = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^[a-z0-9-]{1,60}$/, "Logo tidak valid").nullable());
/** Tampilan kartu. Nomor lengkap tidak lewat sini: lihat kartu/actions.ts, disimpan terenkripsi. */
const cardSchema = z.object({
  brand: optSlug,
  last4: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^\d{4}$/, "Isi tepat 4 digit terakhir nomor kartu atau rekening").nullable()),
  card_network: z.preprocess((v) => (v === "" || v == null ? null : v), z.enum(["visa", "mastercard", "gpn", "jcb"]).nullable()),
  card_theme: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^[a-z]{1,20}$/).nullable()),
});
const MIGRATION_HINT = "Fitur ini belum aktif. Jalankan file migrasi 20261231000000_cards_subscriptions.sql di Supabase SQL Editor, lalu coba lagi.";
/** Kolom/tabel belum ada = migrasi terbaru belum dijalankan. */
const missing = (e: { code?: string } | null) => ["42703", "42P01", "PGRST204", "PGRST205", "PGRST202"].includes(e?.code ?? "");
const dbError = (e: { code?: string; message: string }, hint = MIGRATION_HINT) => (missing(e) ? hint : e.message);
const CYCLE_HINT = "Fitur ini belum aktif. Jalankan file migrasi 20270102000000_siklus_kartu.sql di Supabase SQL Editor, lalu coba lagi.";

const photoSchema = z.preprocess(
  (v) => (v === "" || v == null ? null : v),
  z.string().max(400_000, "Foto terlalu besar. Coba foto lain.").regex(/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/, "Foto tidak valid").nullable(),
);
/** Simpan foto kartu. Tema lain = foto lama dihapus supaya tidak tertinggal. */
async function storePhoto(supabase: Awaited<ReturnType<typeof createClient>>, familyId: string, accountId: string, theme: string | null, photo: string | null): Promise<string | null> {
  if (theme !== PHOTO_THEME) {
    const { error } = await supabase.from("card_images").delete().eq("account_id", accountId);
    return error && !missing(error) ? error.message : null;
  }
  if (!photo) return null; // foto lama dipakai terus
  const { error } = await supabase.from("card_images").upsert({ account_id: accountId, family_id: familyId, image: photo, updated_at: new Date().toISOString() });
  return error ? dbError(error, CYCLE_HINT) : null;
}

export async function saveAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengelola akun." };
  const parsed = accountSchema.safeParse({
    ...Object.fromEntries(formData.entries()),
    opening_balance: String(formData.get("opening_balance") ?? "0").replace(/[^\d]/g, "") || "0",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const card = cardSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!card.success) return { error: card.error.issues[0].message };
  const photo = photoSchema.safeParse(formData.get("photo"));
  if (!photo.success) return { error: photo.error.issues[0].message };
  const v = parsed.data;
  const isLiability = v.kind === "credit_card" || v.kind === "loan";
  const row = {
    name: v.name,
    kind: v.kind,
    // Kewajiban disimpan negatif (utang mengurangi kekayaan bersih)
    opening_balance: isLiability ? -v.opening_balance : v.opening_balance,
    opening_date: v.opening_date,
    credit_limit: v.kind === "credit_card" ? v.credit_limit : null,
    owner_user_id: v.owner_user_id,
    ...Object.fromEntries(Object.entries(card.data).filter(([, x]) => x !== null)),
  };
  const supabase = await createClient();
  const id = formData.get("id");
  const { data, error } = id
    ? await supabase.from("accounts").update(row).eq("id", String(id)).eq("family_id", session.familyId).select("id").single()
    : await supabase.from("accounts").insert({ ...row, family_id: session.familyId }).select("id").single();
  if (error) return { error: error.code === "23505" ? "Nama akun sudah dipakai." : dbError(error) };
  const photoError = photo.data ? await storePhoto(supabase, session.familyId, data.id, card.data.card_theme, photo.data) : null;
  revalidateAll();
  return { ok: true, savedId: data.id, message: photoError ? `Akun tersimpan, tetapi fotonya belum. ${photoError}` : undefined };
}

/** Ubah nama dan tampilan kartu. Jenis akun dan saldo tidak tersentuh. */
export async function saveCard(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengubah kartu." };
  const parsed = cardSchema.extend({ id: z.string().uuid(), name: z.string().trim().min(1, "Nama akun wajib diisi").max(60) }).safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const photo = photoSchema.safeParse(formData.get("photo"));
  if (!photo.success) return { error: photo.error.issues[0].message };
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const photoError = await storePhoto(supabase, session.familyId, id, row.card_theme, photo.data);
  if (photoError) return { error: photoError };
  const { error } = await supabase.from("accounts").update(row).eq("id", id).eq("family_id", session.familyId);
  if (error) return { error: error.code === "23505" ? "Nama akun sudah dipakai." : dbError(error) };
  revalidateAll();
  return { ok: true, message: `${row.name} diperbarui.` };
}

export async function setAccountArchived(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator." };
  const id = z.string().uuid().parse(formData.get("id"));
  const archive = formData.get("archive") === "1";
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true };
}

// ---------------------------------------------------------------- Kategori
export async function createCategory(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const parsed = z
    .object({ name: z.string().trim().min(1, "Nama kategori wajib diisi").max(60), kind: z.enum(["income", "expense"]), group_name: z.string().trim().min(1).max(60) })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("categories").insert({ ...parsed.data, family_id: session.familyId, sort_order: 1000 });
  if (error) return { error: error.code === "23505" ? "Kategori dengan nama ini sudah ada." : error.message };
  revalidateAll();
  return { ok: true };
}

export async function setCategoryArchived(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator." };
  const id = z.string().uuid().parse(formData.get("id"));
  const archive = formData.get("archive") === "1";
  const supabase = await createClient();
  const { error } = await supabase.from("categories").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true };
}

export async function updateCategory(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengubah kategori." };
  const parsed = z
    .object({ id: z.string().uuid(), name: z.string().trim().min(1, "Nama kategori wajib diisi").max(60), group_name: z.string().trim().min(1, "Kelompok wajib diisi").max(60) })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...fields } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("categories").update(fields).eq("id", id).eq("family_id", session.familyId);
  if (error) return { error: error.code === "23505" ? "Kategori dengan nama ini sudah ada." : error.message };
  revalidateAll();
  return { ok: true };
}

/** Hapus kategori yang belum pernah dipakai. Yang sudah dipakai harus diarsipkan agar riwayat utuh. */
export async function deleteCategory(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat menghapus kategori." };
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Kategori tidak valid" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").delete().eq("id", id.data).eq("family_id", session.familyId).select("id");
  if (error) return { error: error.code === "23503" ? "Kategori ini sudah dipakai di transaksi. Arsipkan saja agar riwayat tetap utuh." : error.message };
  if (!data?.length) return { error: "Kategori tidak ditemukan atau Anda tidak berhak menghapusnya." };
  revalidateAll();
  return { ok: true };
}

// ---------------------------------------------------------------- Anggaran
export async function saveBudget(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengubah anggaran." };
  const month = z.string().regex(/^\d{4}-\d{2}-01$/).safeParse(formData.get("month"));
  if (!month.success) return { error: "Bulan tidak valid" };

  const lines: { category_id: string; amount: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("line:")) continue;
    const category_id = key.slice(5);
    const amount = Number(String(value).replace(/[^\d]/g, "") || "0");
    if (!z.string().uuid().safeParse(category_id).success || amount > MAX_AMOUNT) return { error: "Data anggaran tidak valid" };
    lines.push({ category_id, amount });
  }
  const total = lines.reduce((s, l) => s + l.amount, 0);

  const supabase = await createClient();
  const { data: budget, error: bErr } = await supabase
    .from("budgets")
    .upsert({ family_id: session.familyId, month: month.data, total_amount: total }, { onConflict: "family_id,month" })
    .select("id")
    .single();
  if (bErr || !budget) return { error: bErr?.message ?? "Gagal menyimpan anggaran" };

  const keep = lines.filter((l) => l.amount > 0);
  const drop = lines.filter((l) => l.amount === 0).map((l) => l.category_id);
  if (keep.length) {
    const { error } = await supabase
      .from("budget_lines")
      .upsert(keep.map((l) => ({ ...l, budget_id: budget.id, family_id: session.familyId })), { onConflict: "budget_id,category_id" });
    if (error) return { error: error.message };
  }
  if (drop.length) {
    const { error } = await supabase.from("budget_lines").delete().eq("budget_id", budget.id).in("category_id", drop);
    if (error) return { error: error.message };
  }
  // Total selalu dihitung ulang dari baris yang tersimpan (aman saat menyalin sebagian).
  const { data: allLines } = await supabase.from("budget_lines").select("amount").eq("budget_id", budget.id);
  await supabase.from("budgets").update({ total_amount: (allLines ?? []).reduce((sum, l) => sum + Number(l.amount), 0) }).eq("id", budget.id);
  revalidateAll();
  return { ok: true };
}

export async function copyBudgetFromPrevious(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator." };
  const month = z.string().regex(/^\d{4}-\d{2}-01$/).parse(formData.get("month"));
  const prev = z.string().regex(/^\d{4}-\d{2}-01$/).parse(formData.get("prev_month"));
  const supabase = await createClient();
  const { data: prevBudget } = await supabase.from("budgets").select("id").eq("family_id", session.familyId).eq("month", prev).maybeSingle();
  if (!prevBudget) return { error: "Bulan sebelumnya belum punya anggaran." };
  const { data: prevLines } = await supabase.from("budget_lines").select("category_id, amount").eq("budget_id", prevBudget.id);
  const fd = new FormData();
  fd.set("month", month);
  for (const l of prevLines ?? []) fd.set(`line:${l.category_id}`, String(l.amount));
  return saveBudget(undefined, fd);
}

/** Hapus seluruh anggaran satu bulan (baris ikut terhapus). Transaksi tidak tersentuh. */
export async function deleteBudget(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat menghapus anggaran." };
  const month = z.string().regex(/^\d{4}-\d{2}-01$/).safeParse(formData.get("month"));
  if (!month.success) return { error: "Bulan tidak valid" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("budgets").delete().eq("family_id", session.familyId).eq("month", month.data).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Anggaran tidak ditemukan." };
  revalidateAll();
  return { ok: true };
}

/** Hapus satu kategori dari anggaran bulan itu, lalu perbarui totalnya. */
export async function deleteBudgetLine(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengubah anggaran." };
  const month = z.string().regex(/^\d{4}-\d{2}-01$/).safeParse(formData.get("month"));
  const categoryId = z.string().uuid().safeParse(formData.get("category_id"));
  if (!month.success || !categoryId.success) return { error: "Data tidak valid" };
  const supabase = await createClient();
  const { data: budget } = await supabase.from("budgets").select("id").eq("family_id", session.familyId).eq("month", month.data).maybeSingle();
  if (!budget) return { error: "Anggaran tidak ditemukan." };
  const { error } = await supabase.from("budget_lines").delete().eq("budget_id", budget.id).eq("category_id", categoryId.data);
  if (error) return { error: error.message };
  const { data: rest } = await supabase.from("budget_lines").select("amount").eq("budget_id", budget.id);
  const total = (rest ?? []).reduce((sum, l) => sum + Number(l.amount), 0);
  await supabase.from("budgets").update({ total_amount: total }).eq("id", budget.id);
  revalidateAll();
  return { ok: true };
}

/** Ubah nominal satu kategori di anggaran bulan itu. */
export async function setBudgetLine(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengubah anggaran." };
  const month = z.string().regex(/^\d{4}-\d{2}-01$/).safeParse(formData.get("month"));
  const categoryId = z.string().uuid().safeParse(formData.get("category_id"));
  const amount = amountSchema.safeParse(String(formData.get("amount") ?? "").replace(/[^\d]/g, ""));
  if (!month.success || !categoryId.success) return { error: "Data tidak valid" };
  if (!amount.success) return { error: amount.error.issues[0].message };
  const supabase = await createClient();
  const { data: budget } = await supabase.from("budgets").select("id").eq("family_id", session.familyId).eq("month", month.data).maybeSingle();
  if (!budget) return { error: "Anggaran tidak ditemukan." };
  const { error } = await supabase.from("budget_lines").upsert({ budget_id: budget.id, family_id: session.familyId, category_id: categoryId.data, amount: amount.data }, { onConflict: "budget_id,category_id" });
  if (error) return { error: error.message };
  const { data: rest } = await supabase.from("budget_lines").select("amount").eq("budget_id", budget.id);
  const total = (rest ?? []).reduce((sum, l) => sum + Number(l.amount), 0);
  await supabase.from("budgets").update({ total_amount: total }).eq("id", budget.id);
  revalidateAll();
  return { ok: true };
}

// ---------------------------------------------------------------- Tagihan & cicilan
const billSchema = z.object({
  id: optUuid,
  kind: z.enum(["household", "subscription", "other", "credit_card", "paylater", "instalment"]),
  name: z.string().trim().min(1, "Nama tagihan wajib diisi").max(80),
  provider: optText(80),
  amount: z.preprocess((v) => String(v ?? "").replace(/[^\d]/g, ""), amountSchema),
  due_day: z.coerce.number().int().min(1, "Tanggal jatuh tempo 1–31").max(31, "Tanggal jatuh tempo 1–31"),
  start_month: z.string().regex(/^\d{4}-\d{2}$/, "Bulan mulai tidak valid"),
  total_instalments: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(1).max(600).nullable()),
  category_id: optUuid,
  liability_account_id: optUuid,
  pay_from_account_id: optUuid,
  notes: optText(280),
});

function revalidateBills() {
  revalidatePath("/tagihan");
  revalidatePath("/utang");
  revalidatePath("/");
}

export async function saveBill(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengatur tagihan." };
  const parsed = billSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, start_month, ...v } = parsed.data;
  if (!v.liability_account_id && !v.category_id) return { error: "Pilih kategori pengeluaran, atau hubungkan ke akun kartu kredit/pinjaman." };
  const row = { ...v, start_month: `${start_month}-01`, category_id: v.liability_account_id ? null : v.category_id };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("bills").update(row).eq("id", id).eq("family_id", session.familyId)
    : await supabase.from("bills").insert({ ...row, family_id: session.familyId });
  if (error) return { error: error.message };
  revalidateBills();
  return { ok: true, message: id ? "Tagihan diperbarui." : `${v.name} ditambahkan.` };
}

export async function deleteBill(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat menghapus tagihan." };
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Data tidak valid" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("bills").delete().eq("id", id.data).eq("family_id", session.familyId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Tagihan tidak ditemukan." };
  revalidateBills();
  return { ok: true, message: "Tagihan dihapus. Transaksi pembayaran lama tetap tersimpan." };
}

/** Bayar tagihan bulan ini: buat transaksinya (pengeluaran, atau transfer ke akun utang) lalu tandai lunas. */
export async function payBill(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const parsed = z
    .object({
      bill_id: z.string().uuid(),
      period: dateSchema, // tanggal 1 untuk siklus bulanan, tanggal tagihannya sendiri untuk siklus mingguan
      amount: z.preprocess((v) => String(v ?? "").replace(/[^\d]/g, ""), amountSchema),
      account_id: z.string().uuid("Pilih akun pembayar"),
      paid_on: dateSchema,
      client_request_id: z.string().uuid(),
    })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const supabase = await createClient();
  const { data: bill } = await supabase.from("bills").select("id, name, category_id, liability_account_id").eq("id", v.bill_id).eq("family_id", session.familyId).maybeSingle();
  if (!bill) return { error: "Tagihan tidak ditemukan." };
  if (!bill.liability_account_id && !bill.category_id) return { error: "Tagihan ini belum punya kategori. Ubah tagihannya dulu." };
  if (bill.liability_account_id === v.account_id) return { error: "Akun pembayar tidak boleh sama dengan akun utangnya." };

  const txn = bill.liability_account_id
    ? { type: "transfer" as const, to_account_id: bill.liability_account_id, category_id: null }
    : { type: "expense" as const, to_account_id: null, category_id: bill.category_id };
  const { data: t, error: tErr } = await supabase
    .from("transactions")
    .upsert(
      { ...txn, family_id: session.familyId, amount: v.amount, account_id: v.account_id, occurred_on: v.paid_on, description: `Bayar ${bill.name}`.slice(0, 280), client_request_id: v.client_request_id, paid_by: session.userId },
      { onConflict: "family_id,client_request_id" },
    )
    .select("id")
    .single();
  if (tErr) return { error: tErr.message };
  const { error } = await supabase.from("bill_payments").insert({ family_id: session.familyId, bill_id: bill.id, period: v.period, amount: v.amount, paid_on: v.paid_on, transaction_id: t.id });
  if (error) {
    // Sudah lunas: kiriman ulang yang sama dianggap berhasil, selain itu (mis. pasangan membayar lebih dulu) transaksi ini dibatalkan supaya tidak dobel.
    const { data: twin } = error.code === "23505" ? await supabase.from("bill_payments").select("transaction_id").eq("bill_id", bill.id).eq("period", v.period).maybeSingle() : { data: null };
    if (twin?.transaction_id !== t.id) {
      await supabase.from("transactions").update({ status: "cancelled", cancel_reason: "Pembayaran tagihan gagal dicatat" }).eq("id", t.id);
      revalidateAll();
      return { error: twin ? `${bill.name} sudah ditandai lunas sebelumnya.` : error.code === "23514" ? CYCLE_HINT : error.message };
    }
  }
  revalidateAll();
  return { ok: true, message: `${bill.name} lunas. Transaksinya sudah tercatat.` };
}

/** Batalkan tanda lunas: hapus catatan pembayaran dan batalkan transaksinya (tetap ada di riwayat audit). */
export async function unpayBill(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const id = z.string().uuid().safeParse(formData.get("payment_id"));
  if (!id.success) return { error: "Data tidak valid" };
  const supabase = await createClient();
  const { data: pay } = await supabase.from("bill_payments").select("id, transaction_id").eq("id", id.data).eq("family_id", session.familyId).maybeSingle();
  if (!pay) return { error: "Pembayaran tidak ditemukan." };
  if (pay.transaction_id) {
    const { error } = await supabase.from("transactions").update({ status: "cancelled", cancel_reason: "Tanda lunas tagihan dibatalkan" }).eq("id", pay.transaction_id);
    if (error) return { error: error.message };
  }
  const { error } = await supabase.from("bill_payments").delete().eq("id", pay.id);
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true, message: "Tanda lunas dibatalkan dan transaksinya dibatalkan." };
}

// ---------------------------------------------------------------- Langganan
const subscriptionSchema = z.object({
  id: optUuid,
  name: z.string().trim().min(1, "Nama langganan wajib diisi").max(80),
  brand: optSlug,
  amount: z.preprocess((v) => String(v ?? "").replace(/[^\d]/g, ""), amountSchema),
  cycle_unit: z.enum(["week", "month"]),
  cycle_count: z.coerce.number().int().min(1, "Siklus minimal 1").max(60, "Siklus maksimal 60"),
  next_date: dateSchema,
  category_id: z.string().uuid("Pilih kategori pengeluaran"),
  pay_from_account_id: optUuid,
  notes: optText(280),
});

export async function saveSubscription(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengatur langganan." };
  const parsed = subscriptionSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, next_date, cycle_unit, cycle_count, ...rest } = parsed.data;
  const yearly = cycle_unit === "month" && cycle_count === 12;
  const row = { ...rest, frequency: yearly ? "yearly" : "monthly" };
  // Jadwal hanya berubah bila tanggal atau siklusnya diubah, supaya tagihan lama yang belum dibayar tidak hilang.
  const sameDate = !!id && formData.get("initial_date") === next_date;
  const sameSchedule = sameDate && formData.get("initial_cycle") === `${cycle_unit}:${cycle_count}`;
  const schedule = sameSchedule ? {} : { start_month: `${next_date.slice(0, 7)}-01`, ...(sameDate && cycle_unit === "month" ? {} : { due_day: Number(next_date.slice(8, 10)) }) };
  const cycle = sameSchedule ? {} : { cycle_unit, cycle_count, cycle_anchor: next_date };
  const supabase = await createClient();
  const save = (extra: object) => id
    ? supabase.from("bills").update({ ...row, ...schedule, ...extra }).eq("id", id).eq("family_id", session.familyId).eq("kind", "subscription")
    : supabase.from("bills").insert({ ...row, ...schedule, ...extra, kind: "subscription", family_id: session.familyId });
  let { error } = await save(cycle);
  if (missing(error)) { // migrasi siklus belum dijalankan: bulanan dan tahunan tetap bisa
    if (!yearly && !(cycle_unit === "month" && cycle_count === 1)) return { error: CYCLE_HINT };
    ({ error } = await save({}));
  }
  if (error) return { error: dbError(error) };
  revalidateAll();
  return { ok: true, message: id ? `${row.name} diperbarui.` : `${row.name} ditambahkan.` };
}

export async function setSubscriptionPaused(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat menjeda langganan." };
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Data tidak valid" };
  const pause = formData.get("pause") === "1";
  const supabase = await createClient();
  const { data, error } = await supabase.from("bills")
    .update(pause ? { paused_at: new Date().toISOString() } : { paused_at: null, active_from: todayJakarta() })
    .eq("id", id.data).eq("family_id", session.familyId).eq("kind", "subscription").select("name");
  if (error) return { error: dbError(error) };
  if (!data?.length) return { error: "Langganan tidak ditemukan." };
  revalidateAll();
  return { ok: true, message: pause ? `${data[0].name} dijeda. Tidak ada tagihan dan pengingat sampai dilanjutkan.` : `${data[0].name} aktif lagi.` };
}

// ---------------------------------------------------------------- Pustaka logo
const logoSchema = z.preprocess(
  (v) => (v === "" || v == null ? null : v),
  z.string().max(90_000, "Gambar terlalu besar").regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/, "Gambar tidak valid").nullable(),
);

/** Tambah bank/aplikasi sendiri, atau ganti logo bawaan (bila slug-nya diisi). savedId = slug. */
export async function saveBrand(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengatur logo." };
  const parsed = z
    .object({ slug: optSlug, name: z.string().trim().min(1, "Nama wajib diisi").max(60), kind: z.enum(["bank", "wallet", "app"]), logo: logoSchema })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const base = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "logo";
  const slug = v.slug ?? `${base}-${crypto.randomUUID().slice(0, 6)}`;
  const supabase = await createClient();
  const { error } = await supabase.from("brands").upsert({ ...v, slug, family_id: session.familyId }, { onConflict: "family_id,slug" });
  if (error) return { error: dbError(error) };
  revalidateAll();
  return { ok: true, savedId: slug, message: `Logo ${v.name} disimpan.` };
}

export async function deleteBrand(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengatur logo." };
  const slug = optSlug.safeParse(formData.get("slug"));
  if (!slug.success || !slug.data) return { error: "Data tidak valid" };
  const supabase = await createClient();
  const { error } = await supabase.from("brands").delete().eq("slug", slug.data).eq("family_id", session.familyId);
  if (error) return { error: dbError(error) };
  revalidateAll();
  return { ok: true, message: "Logo milik keluarga dihapus." };
}

// ---------------------------------------------------------------- Notifikasi
/** Kunci publik untuk berlangganan notifikasi. null = kunci server Supabase atau migrasinya belum ada. */
export async function getPushPublicKey(): Promise<string | null> {
  await getSession();
  return (await pushKeys())?.publicKey ?? null;
}

export async function savePushSubscription(input: unknown): Promise<ActionResult> {
  await getSession();
  const parsed = z
    .object({ endpoint: z.string().max(1000).refine(isPushEndpoint, "Layanan notifikasi peramban ini tidak dikenal."), keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }) })
    .safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").insert({ endpoint: parsed.data.endpoint, ...parsed.data.keys });
  return error ? { error: dbError(error) } : { ok: true };
}

export async function deletePushSubscription(endpoint: string): Promise<ActionResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", String(endpoint));
  return error ? { error: error.message } : { ok: true };
}

/** Kirim satu notifikasi ke perangkat ini, supaya pengguna bisa memastikan notifikasinya sampai. */
export async function sendTestPush(endpoint: string): Promise<ActionResult> {
  await getSession();
  const supabase = await createClient();
  const [keys, { data: device }] = await Promise.all([pushKeys(), supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("endpoint", String(endpoint)).maybeSingle()]);
  if (!keys) return { error: "Notifikasi belum disiapkan di server." };
  const result = device ? await sendPush(keys, device, { title: "Notifikasi sudah sampai", body: "HP ini siap menerima konfirmasi transaksi.", url: "/otomatis", tag: "uji" }) : "gone";
  if (result === "gone") return { error: "HP ini tidak terdaftar lagi. Matikan saklar notifikasinya, lalu nyalakan kembali." };
  return result === "sent" ? { ok: true } : { error: "Layanan notifikasi menolak kiriman. Coba lagi sebentar lagi." };
}

// ---------------------------------------------------------------- Wishlist
const urlSchema = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() || null : null),
  z.string().max(2000).url("Tautan tidak valid").refine((u) => /^https?:\/\//i.test(u), "Tautan harus diawali http:// atau https://").nullable(),
);
const optAmount = z.preprocess((v) => { const n = String(v ?? "").replace(/[^\d]/g, ""); return n ? n : null; }, amountSchema.nullable());

export async function saveWish(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const parsed = z
    .object({ id: optUuid, name: z.string().trim().min(1, "Nama barang wajib diisi").max(120), url: urlSchema, price: optAmount, notes: optText(280) })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...fields } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("wishlist_items").update(fields).eq("id", id).eq("family_id", session.familyId)
    : await supabase.from("wishlist_items").insert({ ...fields, family_id: session.familyId });
  if (error) return { error: error.message };
  revalidatePath("/wishlist");
  return { ok: true, message: id ? "Perubahan disimpan." : `${fields.name} ditambahkan.` };
}

/** Tandai sudah dibeli; opsional langsung catat sebagai pengeluaran. */
export async function markWishPurchased(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const parsed = z
    .object({
      id: z.string().uuid(),
      record: z.enum(["0", "1"]),
      amount: optAmount,
      account_id: optUuid,
      category_id: optUuid,
      occurred_on: dateSchema,
      client_request_id: z.string().uuid(),
    })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const supabase = await createClient();
  const { data: item } = await supabase.from("wishlist_items").select("id, name, status").eq("id", v.id).eq("family_id", session.familyId).maybeSingle();
  if (!item) return { error: "Barang tidak ditemukan." };

  let transactionId: string | null = null;
  if (v.record === "1") {
    if (!v.amount) return { error: "Isi harga yang dibayar." };
    if (!v.account_id) return { error: "Pilih akun pembayar." };
    if (!v.category_id) return { error: "Pilih kategori." };
    const { data: txn, error } = await supabase
      .from("transactions")
      .upsert(
        { family_id: session.familyId, type: "expense", amount: v.amount, account_id: v.account_id, category_id: v.category_id, occurred_on: v.occurred_on, description: `Wishlist: ${item.name}`.slice(0, 280), client_request_id: v.client_request_id, paid_by: session.userId },
        { onConflict: "family_id,client_request_id" },
      )
      .select("id")
      .single();
    if (error) return { error: error.message };
    transactionId = txn.id;
  }
  const { error } = await supabase.from("wishlist_items").update({ status: "purchased", transaction_id: transactionId, ...(v.amount ? { price: v.amount } : {}) }).eq("id", v.id);
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true, message: transactionId ? `${item.name} ditandai sudah dibeli dan dicatat sebagai pengeluaran.` : `${item.name} ditandai sudah dibeli.` };
}

export async function setWishWanted(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Data tidak valid" };
  const supabase = await createClient();
  // Transaksi yang sudah tercatat tidak dihapus; batalkan lewat halaman transaksi bila perlu.
  const { error } = await supabase.from("wishlist_items").update({ status: "wanted" }).eq("id", id.data).eq("family_id", session.familyId);
  if (error) return { error: error.message };
  revalidatePath("/wishlist");
  return { ok: true, message: "Dikembalikan ke daftar keinginan." };
}

export async function deleteWish(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Data tidak valid" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("wishlist_items").delete().eq("id", id.data).eq("family_id", session.familyId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Barang tidak ditemukan." };
  revalidatePath("/wishlist");
  return { ok: true, message: "Dihapus dari wishlist." };
}

// ---------------------------------------------------------------- Anggota
export async function inviteMember(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengundang." };
  const parsed = z
    .object({ email: z.string().trim().toLowerCase().email("Format email tidak valid"), role: z.enum(["admin", "member"]) })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("family_invites").insert({ ...parsed.data, family_id: session.familyId, invited_by: session.userId });
  if (error) return { error: error.code === "23505" ? "Email ini sudah diundang." : error.message };
  revalidatePath("/anggota");
  return { ok: true };
}

export async function revokeInvite(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator." };
  const supabase = await createClient();
  const { error } = await supabase.from("family_invites").delete().eq("id", z.string().uuid().parse(formData.get("id")));
  if (error) return { error: error.message };
  revalidatePath("/anggota");
  return { ok: true };
}

export async function setMemberRole(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator." };
  const userId = z.string().uuid().parse(formData.get("user_id"));
  if (userId === session.userId) return { error: "Anda tidak dapat mengubah peran sendiri." };
  const role = z.enum(["admin", "member"]).parse(formData.get("role"));
  const supabase = await createClient();
  const { error } = await supabase.from("family_members").update({ role }).eq("user_id", userId).eq("family_id", session.familyId);
  if (error) return { error: error.message };
  revalidatePath("/anggota");
  return { ok: true };
}

export async function updateDisplayName(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await getSession();
  const name = z.string().trim().min(1, "Nama wajib diisi").max(60).safeParse(formData.get("display_name"));
  if (!name.success) return { error: name.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_display_name", { p_display_name: name.data });
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true };
}

// ---------------------------------------------------------------- WhatsApp
export async function createWhatsappCode(accountId: string): Promise<{ code?: string; error?: string }> {
  await getSession();
  const id = z.string().uuid().safeParse(accountId);
  if (!id.success) return { error: "Pilih akun bawaan." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("whatsapp_create_code", { p_account_id: id.data });
  return error ? { error: error.message } : { code: data as string };
}

export async function setWhatsappAccount(accountId: string): Promise<ActionResult> {
  await getSession();
  const id = z.string().uuid().safeParse(accountId);
  if (!id.success) return { error: "Pilih akun bawaan." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("whatsapp_set_account", { p_account_id: id.data });
  if (error) return { error: error.message };
  revalidatePath("/pengaturan");
  return { ok: true };
}

export async function unlinkWhatsapp(): Promise<ActionResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("whatsapp_unlink");
  if (error) return { error: error.message };
  revalidatePath("/pengaturan");
  return { ok: true };
}

// ---------------------------------------------------------------- Pencatatan otomatis dari notifikasi
export async function createNotifKey(): Promise<{ key?: string; error?: string }> {
  await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("notif_create_key");
  if (error) return { error: error.message };
  revalidatePath("/otomatis");
  return { key: data as string };
}

export async function revokeNotifKey(): Promise<ActionResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("notif_revoke_key");
  if (error) return { error: error.message };
  revalidatePath("/otomatis");
  return { ok: true };
}

export async function setNotifSource(source: string, accountId: string): Promise<ActionResult> {
  await getSession();
  const v = z.object({ source: z.string().min(1).max(80), accountId: z.string().uuid() }).safeParse({ source, accountId });
  if (!v.success) return { error: "Pilih akun." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("notif_set_source", { p_source: v.data.source, p_account_id: v.data.accountId });
  if (error) return { error: error.message };
  revalidatePath("/otomatis");
  return { ok: true };
}

const resolveSchema = z
  .object({ id: z.string().uuid(), type: z.enum(["income", "expense", "transfer"]), account_id: z.string().uuid("Pilih akun"), to_account_id: optUuid, category_id: optUuid })
  .superRefine((v, ctx) => {
    if (v.type === "transfer" && (!v.to_account_id || v.to_account_id === v.account_id)) ctx.addIssue({ code: "custom", message: "Pilih akun tujuan yang berbeda dari akun asal" });
    if (v.type !== "transfer" && !v.category_id) ctx.addIssue({ code: "custom", message: "Pilih kategori" });
  });

export async function resolveNotif(input: z.input<typeof resolveSchema>): Promise<ActionResult> {
  await getSession();
  const v = resolveSchema.safeParse(input);
  if (!v.success) return { error: v.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("notif_resolve", {
    p_id: v.data.id, p_type: v.data.type, p_account_id: v.data.account_id, p_to_account_id: v.data.to_account_id, p_category_id: v.data.category_id,
  });
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true };
}

/** Catat apa adanya yang hanya menunggu konfirmasi. Yang meragukan tetap harus dibuka satu per satu. */
export async function confirmNotifs(ids: string[]): Promise<ActionResult> {
  await getSession();
  const v = z.array(z.string().uuid()).min(1).max(50).safeParse(ids);
  if (!v.success) return { error: "Notifikasi tidak ditemukan." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("notification_inbox").select("id, type, account_id, category_id").in("id", v.data).eq("status", "pending").eq("reason", "confirm");
  if (error) return { error: error.message };
  let failed = 0;
  for (const n of data) {
    const { error: e } = await supabase.rpc("notif_resolve", { p_id: n.id, p_type: n.type, p_account_id: n.account_id, p_to_account_id: null, p_category_id: n.category_id });
    if (e) failed++;
  }
  revalidateAll();
  return failed ? { error: `${failed} transaksi belum tercatat. Buka satu per satu untuk memeriksanya.` } : { ok: true };
}

export async function setNotifConfirm(on: boolean): Promise<ActionResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("notif_set_confirm", { p_on: on === true });
  if (error) return { error: error.message };
  revalidatePath("/otomatis");
  return { ok: true };
}

export async function dismissNotif(id: string): Promise<ActionResult> {
  await getSession();
  if (!z.string().uuid().safeParse(id).success) return { error: "Notifikasi tidak ditemukan." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("notif_dismiss", { p_id: id });
  if (error) return { error: error.message };
  revalidateAll();
  return { ok: true };
}

/** Batalkan notifikasi yang baru dicatat: transaksinya dibatalkan dan notifikasinya menunggu lagi. */
export async function undoNotif(id: string): Promise<ActionResult> {
  await getSession();
  if (!z.string().uuid().safeParse(id).success) return { error: "Notifikasi tidak ditemukan." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("notif_undo", { p_id: id });
  if (error) return { error: dbError(error, CYCLE_HINT) };
  revalidateAll();
  return { ok: true };
}
