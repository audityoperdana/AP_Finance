"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rupiah, todayJakarta } from "@/lib/format";
import { limitGap, limitReasons, shiftedOpening } from "@/lib/limit";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const MAX = 999_999_999_999;
const schema = z.object({
  id: z.string().uuid(),
  limit: z.number().int().positive("Isi limit kartunya").max(MAX),
  remaining: z.number().int().min(0).max(MAX),
  /** Saldo yang dilihat pengguna saat mengisi. Kalau sudah berubah, selisihnya dihitung ulang dulu. */
  seenBalance: z.number().int(),
  /** null = tidak ada selisih, hanya limitnya yang disimpan */
  reason: z.enum(["fee", "spend", "pay", "refund", "same"]).nullable(),
  amount: z.number().int().min(0).max(MAX),
  category_id: z.string().uuid().nullable(),
  from_account_id: z.string().uuid().nullable(),
  client_request_id: z.string().uuid(),
});
export type MatchLimitInput = z.infer<typeof schema>;
export type MatchLimitResult = { ok: true; left: number; message: string } | { ok: false; error: string };

const NOTE = { fee: "Bunga, denda, dan biaya kartu", spend: "Belanja yang belum tercatat", pay: "Pembayaran kartu", refund: "Refund atau cashback kartu" } as const;

/** Samakan sisa limit dengan kartu asli: simpan limitnya, lalu catat selisihnya sesuai penyebab yang dipilih. */
export async function matchLimit(input: MatchLimitInput): Promise<MatchLimitResult> {
  const session = await getSession();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  const isAdmin = session.role === "admin";
  const supabase = await createClient();
  const { data: card, error: readError } = await supabase.from("account_balances").select("name, kind, credit_limit, opening_balance, balance").eq("id", v.id).eq("family_id", session.familyId).maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  if (!card || card.kind !== "credit_card") return { ok: false, error: "Kartu kredit tidak ditemukan." };

  const balance = Number(card.balance), opening = Number(card.opening_balance);
  const gap = limitGap({ limit: v.limit, remaining: v.remaining, balance });
  if (balance !== v.seenBalance) {
    // Kiriman ulang dari sentuhan yang sama (mis. sinyal putus) sudah tersimpan: jangan dicatat dua kali.
    const { data: twin } = await supabase.from("transactions").select("id").eq("family_id", session.familyId).eq("client_request_id", v.client_request_id).maybeSingle();
    revalidatePath("/", "layout");
    return twin ? { ok: true, left: gap, message: "Selisih sudah tercatat." } : { ok: false, error: "Catatan kartu ini baru saja berubah. Cek lagi selisihnya, lalu geser sekali lagi." };
  }

  // Semua diperiksa dulu, baru ada yang disimpan.
  if (v.reason === null ? gap !== 0 : !limitReasons(gap, opening, isAdmin).includes(v.reason)) return { ok: false, error: "Selisihnya berubah. Cek lagi angkanya." };
  if (v.reason !== null && (v.amount < 1 || v.amount > Math.abs(gap))) return { ok: false, error: `Jumlahnya antara Rp 1 dan ${rupiah(Math.abs(gap))}.` };
  if (v.reason === "pay" && (!v.from_account_id || v.from_account_id === v.id)) return { ok: false, error: "Pilih rekening yang dipakai membayar." };
  if (v.reason && ["fee", "spend", "refund"].includes(v.reason) && !v.category_id) return { ok: false, error: "Pilih kategorinya." };

  if (Number(card.credit_limit ?? 0) !== v.limit) {
    if (!isAdmin) return { ok: false, error: "Hanya Administrator yang dapat mengubah limit kartu." };
    const { error } = await supabase.from("accounts").update({ credit_limit: v.limit }).eq("id", v.id).eq("family_id", session.familyId);
    if (error) return { ok: false, error: error.message };
  }

  const signed = Math.sign(gap) * v.amount;
  if (v.reason === "same") {
    const { data, error } = await supabase.from("accounts").update({ opening_balance: shiftedOpening(opening, signed)! })
      .eq("id", v.id).eq("family_id", session.familyId).eq("opening_balance", opening).select("id");
    if (error || !data?.length) return { ok: false, error: error?.message ?? "Catatan kartu ini baru saja berubah. Coba lagi." };
  } else if (v.reason) {
    const move = v.reason === "pay"
      ? { type: "transfer", account_id: v.from_account_id, to_account_id: v.id, category_id: null }
      : { type: v.reason === "refund" ? "income" : "expense", account_id: v.id, to_account_id: null, category_id: v.category_id };
    const { error } = await supabase.from("transactions").upsert(
      { ...move, family_id: session.familyId, amount: v.amount, occurred_on: todayJakarta(), description: NOTE[v.reason], paid_by: session.userId, client_request_id: v.client_request_id },
      { onConflict: "family_id,client_request_id", ignoreDuplicates: true },
    );
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/", "layout");
  const left = v.reason ? gap - signed : 0;
  return { ok: true, left, message: left ? `${rupiah(v.amount)} tercatat. Masih ada selisih ${rupiah(Math.abs(left))}.` : `Sisa limit ${card.name} sekarang sama, ${rupiah(v.remaining)}.` };
}

const statementSchema = z.object({
  id: z.string().uuid(),
  seenBalance: z.number().int(),
  add: z.array(z.object({
    client_request_id: z.string().uuid(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
    description: z.string().trim().max(280),
    amount: z.number().int().positive().max(MAX),
    kind: z.enum(["expense", "income", "payment"]),
    category_id: z.string().uuid().nullable(),
    from_account_id: z.string().uuid().nullable(),
  })).max(500),
  cancel: z.array(z.string().uuid()).max(500),
  /** Utang yang masih harus ditambah (positif) atau dikurangi lewat saldo awal supaya totalnya sama */
  shift: z.number().int().min(-MAX).max(MAX),
});
export type ApplyStatementInput = z.infer<typeof statementSchema>;

/** Terapkan hasil pencocokan PDF tagihan. Yang dikirim hanya baris pilihan pengguna, bukan isi PDF-nya. */
export async function applyStatement(input: ApplyStatementInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getSession();
  const parsed = statementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  if (v.add.some((a) => (a.kind === "payment" ? !a.from_account_id || a.from_account_id === v.id : !a.category_id))) return { ok: false, error: "Lengkapi dulu kategori dan rekening pembayarnya." };
  const supabase = await createClient();
  const { data: card, error: readError } = await supabase.from("account_balances").select("kind, opening_balance, balance").eq("id", v.id).eq("family_id", session.familyId).maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  if (!card || card.kind !== "credit_card") return { ok: false, error: "Kartu kredit tidak ditemukan." };
  if (Number(card.balance) !== v.seenBalance) {
    revalidatePath("/", "layout");
    return { ok: false, error: "Catatan kartu ini baru saja berubah. Hasilnya sudah dihitung ulang, cek lagi lalu geser." };
  }
  const opening = Number(card.opening_balance), next = shiftedOpening(opening, v.shift);
  if (v.shift && session.role !== "admin") return { ok: false, error: "Hanya Administrator yang dapat menyesuaikan saldo awal." };
  if (v.shift && next === null) return { ok: false, error: "Selisihnya terlalu besar untuk disamakan. Cek lagi total tagihannya." };

  const today = todayJakarta();
  if (v.add.some((a) => a.date > today)) return { ok: false, error: "Ada tanggal di masa depan. Cek lagi tagihannya." };
  const stop = (message: string) => { revalidatePath("/", "layout"); return { ok: false as const, error: `${message} Yang sudah tersimpan tidak akan dicatat dua kali.` }; };
  if (v.add.length) {
    const { error } = await supabase.from("transactions").upsert(v.add.map((a) => ({
      type: a.kind === "payment" ? "transfer" : a.kind, account_id: a.kind === "payment" ? a.from_account_id : v.id, to_account_id: a.kind === "payment" ? v.id : null,
      category_id: a.kind === "payment" ? null : a.category_id, amount: a.amount, occurred_on: a.date, description: a.description || null,
      family_id: session.familyId, paid_by: session.userId, client_request_id: a.client_request_id,
    })), { onConflict: "family_id,client_request_id", ignoreDuplicates: true });
    if (error) return { ok: false, error: error.message };
  }
  if (v.cancel.length) {
    const { error } = await supabase.from("transactions").update({ status: "cancelled", cancel_reason: "Tidak ada di tagihan kartu" })
      .in("id", v.cancel).eq("family_id", session.familyId).eq("status", "confirmed").or(`account_id.eq.${v.id},to_account_id.eq.${v.id}`);
    if (error) return stop(error.message);
  }
  if (v.shift) {
    const { data, error } = await supabase.from("accounts").update({ opening_balance: next }).eq("id", v.id).eq("family_id", session.familyId).eq("opening_balance", opening).select("id");
    if (error || !data?.length) return stop(error?.message ?? "Saldo awal baru saja berubah.");
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
