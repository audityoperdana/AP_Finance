"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CHIP_CARDS, chipBrand, chipReasons, sumChip, type ChipBrand } from "@/lib/emoney";
import { rupiah, todayJakarta } from "@/lib/format";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const MAX = 99_999_999;
const uuid = z.string().uuid();
const schema = z.object({
  id: uuid,
  /** Saldo yang dilihat pengguna. Kalau sudah berubah, selisihnya dihitung ulang dulu. */
  seenBalance: z.number().int(),
  real: z.number().int().min(0).max(MAX),
  add: z.array(z.object({
    client_request_id: uuid,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
    description: z.string().trim().max(280),
    amount: z.number().int().positive().max(MAX),
    credit: z.boolean(),
    category_id: uuid.nullable(),
    from_account_id: uuid.nullable(),
    /** Pengeluaran yang sudah tercatat dan sebenarnya top up ini: diubah menjadi transfer, tidak dicatat lagi */
    convert_id: uuid.nullable(),
  })).max(200),
  rest: z.object({ reason: z.enum(["spend", "topup", "same"]), category_id: uuid.nullable(), from_account_id: uuid.nullable(), client_request_id: uuid }).nullable(),
});
export type MatchChipInput = z.infer<typeof schema>;
type Result = { ok: true; message: string } | { ok: false; error: string };

/** Catat riwayat dari kartu dan samakan saldonya. Top up selalu transfer, jadi tidak dihitung sebagai pengeluaran. */
export async function matchChip(input: MatchChipInput): Promise<Result> {
  const session = await getSession();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data, today = todayJakarta();
  const supabase = await createClient();
  const { data: card, error: readError } = await supabase.from("account_balances").select("name, kind, brand, opening_balance, balance").eq("id", v.id).eq("family_id", session.familyId).maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  if (!card || !chipBrand(card as { name: string; kind: string; brand: string | null })) return { ok: false, error: "Kartu tidak ditemukan." };
  const done = `Saldo ${card.name} sekarang sama, ${rupiah(v.real)}.`;
  if (Number(card.balance) !== v.seenBalance) {
    revalidatePath("/", "layout");
    // Kiriman ulang dari sentuhan yang sama (mis. sinyal putus) sudah tersimpan.
    return Number(card.balance) === v.real ? { ok: true, message: done } : { ok: false, error: "Catatan kartu ini baru saja berubah. Hasilnya sudah dihitung ulang, cek lagi lalu geser." };
  }

  // Semua diperiksa dulu, baru ada yang disimpan.
  if (v.add.some((a) => a.date > today)) return { ok: false, error: "Ada tanggal di masa depan. Cek lagi riwayatnya." };
  if (v.add.some((a) => (a.credit ? !a.convert_id && (!a.from_account_id || a.from_account_id === v.id) : !a.category_id))) return { ok: false, error: "Lengkapi dulu kategori dan rekening pembayarnya." };
  const gap = v.real - Number(card.balance) - sumChip(v.add);
  if (v.rest ? !chipReasons(gap, session.role === "admin", false).includes(v.rest.reason) : gap !== 0) return { ok: false, error: "Selisihnya berubah. Cek lagi angkanya." };
  if (v.rest?.reason === "spend" && !v.rest.category_id) return { ok: false, error: "Pilih kategori untuk selisihnya." };
  if (v.rest?.reason === "topup" && (!v.rest.from_account_id || v.rest.from_account_id === v.id)) return { ok: false, error: "Pilih rekening yang dipakai top up." };

  const stop = (message: string) => { revalidatePath("/", "layout"); return { ok: false as const, error: `${message} Yang sudah tersimpan tidak akan dicatat dua kali.` }; };
  for (const a of v.add) {
    if (!a.credit || !a.convert_id) continue;
    const { data, error } = await supabase.from("transactions").update({ type: "transfer", to_account_id: v.id, category_id: null })
      .eq("id", a.convert_id).eq("family_id", session.familyId).eq("status", "confirmed").eq("type", "expense").eq("amount", a.amount).neq("account_id", v.id).select("id");
    if (error || !data?.length) return stop(error?.message ?? "Catatan top up yang lama baru saja berubah.");
  }
  const rows = v.add.filter((a) => !a.convert_id).map((a) => ({ credit: a.credit, category_id: a.category_id, from: a.from_account_id, amount: a.amount, date: a.date, description: a.description, key: a.client_request_id }));
  if (v.rest && v.rest.reason !== "same") rows.push({
    credit: gap > 0, category_id: v.rest.category_id, from: v.rest.from_account_id, amount: Math.abs(gap), date: today,
    description: gap > 0 ? `Top up ${card.name}` : `Pemakaian ${card.name}`, key: v.rest.client_request_id,
  });
  if (rows.length) {
    const { error } = await supabase.from("transactions").upsert(rows.map((r) => ({
      type: r.credit ? "transfer" : "expense", account_id: r.credit ? r.from : v.id, to_account_id: r.credit ? v.id : null, category_id: r.credit ? null : r.category_id,
      amount: r.amount, occurred_on: r.date, description: r.description || null, family_id: session.familyId, paid_by: session.userId, client_request_id: r.key,
    })), { onConflict: "family_id,client_request_id", ignoreDuplicates: true });
    if (error) return stop(error.message);
  }
  if (v.rest?.reason === "same") {
    const opening = Number(card.opening_balance);
    const { data, error } = await supabase.from("accounts").update({ opening_balance: opening + gap }).eq("id", v.id).eq("family_id", session.familyId).eq("opening_balance", opening).select("id");
    if (error || !data?.length) return stop(error?.message ?? "Saldo awal baru saja berubah.");
  }
  revalidatePath("/", "layout");
  return { ok: true, message: done };
}

/** Daftarkan kartu baru dengan saldo 0; saldonya menyusul dari pencocokan pertama. */
export async function addChipCard(brand: ChipBrand): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const session = await getSession();
  if (session.role !== "admin") return { ok: false, error: "Hanya Administrator yang dapat menambah kartu." };
  if (!Object.hasOwn(CHIP_CARDS, brand)) return { ok: false, error: "Jenis kartu tidak dikenal." };
  const supabase = await createClient();
  const { data: names, error: readError } = await supabase.from("accounts").select("name").eq("family_id", session.familyId);
  if (readError) return { ok: false, error: readError.message };
  const taken = new Set(names.map((n) => n.name));
  let name: string = CHIP_CARDS[brand];
  for (let i = 2; taken.has(name); i++) name = `${CHIP_CARDS[brand]} ${i}`;
  const { data, error } = await supabase.from("accounts").insert({ name, kind: "e_wallet", brand, opening_balance: 0, family_id: session.familyId }).select("id").single();
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, id: data.id };
}
