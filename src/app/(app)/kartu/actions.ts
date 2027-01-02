"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type AuthenticatorTransport, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
import { openCard, readTicket, sealCard, signTicket, type CardNumber, type Ticket } from "@/lib/card-crypto";
import { getSession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type Result<T> = ({ ok: true } & T) | { ok?: undefined; error: string };
const COOKIE = "kartu";
const NOT_READY = "Nomor kartu belum bisa dipakai. Jalankan migrasi 20270102000000_siklus_kartu.sql dan isi SUPABASE_SECRET_KEY di server.";
const secret = () => process.env.CARD_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || "";
const uuid = z.string().uuid();

async function site() {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  const rpID = host.split(":")[0];
  return { rpID, origin: `${rpID === "localhost" ? "http" : "https"}://${host}` };
}
async function putTicket(t: Ticket, seconds: number) {
  (await cookies()).set(COOKIE, signTicket(secret(), t, seconds), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: seconds });
}
async function takeTicket(user: string, use: Ticket["use"]) {
  const jar = await cookies();
  const t = readTicket(secret(), jar.get(COOKIE)?.value, user, use);
  jar.delete(COOKIE); // sekali pakai
  return t;
}

/** Dipanggil hanya setelah Face ID atau kata sandi cocok. */
async function readCard(familyId: string, accountId: string): Promise<Result<{ card: CardNumber }>> {
  const { data, error } = await createAdminClient().from("card_secrets").select("payload").eq("account_id", accountId).eq("family_id", familyId).maybeSingle();
  if (error) return { error: NOT_READY };
  if (!data) return { error: "Nomor kartu ini belum diisi." };
  const card = openCard(secret(), accountId, data.payload);
  return card ? { ok: true, card } : { error: "Nomor tersimpan tidak bisa dibuka karena kunci server sudah diganti. Isi ulang nomornya." };
}

/** Kartu mana saja yang nomornya sudah diisi, tanpa isinya. null = fitur belum aktif. */
export async function cardsWithNumber(): Promise<string[] | null> {
  const session = await getSession();
  if (!process.env.SUPABASE_SECRET_KEY) return null;
  const { data, error } = await createAdminClient().from("card_secrets").select("account_id").eq("family_id", session.familyId);
  return error ? null : data.map((r) => r.account_id as string);
}

/** Tantangan Face ID untuk perangkat yang sudah didaftarkan. null = belum ada, pakai kata sandi. */
export async function startUnlock(): Promise<Result<{ options: PublicKeyCredentialRequestOptionsJSON | null }>> {
  const session = await getSession();
  if (!process.env.SUPABASE_SECRET_KEY) return { error: NOT_READY };
  const { data, error } = await createAdminClient().from("card_passkeys").select("id, transports").eq("user_id", session.userId);
  if (error) return { error: NOT_READY };
  if (!data.length) return { ok: true, options: null };
  const options = await generateAuthenticationOptions({
    rpID: (await site()).rpID, userVerification: "required",
    allowCredentials: data.map((k) => ({ id: k.id as string, transports: k.transports as AuthenticatorTransport[] })),
  });
  await putTicket({ user: session.userId, use: "buka", challenge: options.challenge }, 180);
  return { ok: true, options };
}

export async function unlockWithPasskey(accountId: string, response: AuthenticationResponseJSON): Promise<Result<{ card: CardNumber }>> {
  const session = await getSession();
  const ticket = await takeTicket(session.userId, "buka");
  if (!ticket?.challenge || !uuid.safeParse(accountId).success || typeof response?.id !== "string") return { error: "Permintaan kedaluwarsa. Coba lagi." };
  const db = createAdminClient();
  const { data: key } = await db.from("card_passkeys").select("id, public_key, counter, transports").eq("id", response.id).eq("user_id", session.userId).maybeSingle();
  if (!key) return { error: "Perangkat ini belum didaftarkan. Pakai kata sandi." };
  const { rpID, origin } = await site();
  try {
    const v = await verifyAuthenticationResponse({
      response, expectedChallenge: ticket.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: key.id, publicKey: new Uint8Array(Buffer.from(key.public_key, "base64url")), counter: Number(key.counter), transports: key.transports },
    });
    if (!v.verified) return { error: "Face ID tidak cocok." };
    await db.from("card_passkeys").update({ counter: v.authenticationInfo.newCounter }).eq("id", key.id).eq("user_id", session.userId);
  } catch {
    return { error: "Face ID tidak cocok. Coba lagi atau pakai kata sandi." };
  }
  return readCard(session.familyId, accountId);
}

export async function unlockWithPassword(accountId: string, password: string): Promise<Result<{ card: CardNumber }>> {
  const session = await getSession();
  if (!process.env.SUPABASE_SECRET_KEY) return { error: NOT_READY };
  if (!uuid.safeParse(accountId).success || typeof password !== "string" || !password || password.length > 200) return { error: "Isi kata sandi akun Anda." };
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user?.email || user.id !== session.userId) return { error: "Masuk lagi, lalu coba sekali lagi." };
  // Klien sementara: sesi login yang sedang dipakai tidak berubah.
  const probe = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await probe.auth.signInWithPassword({ email: user.email, password });
  if (error || data.user?.id !== user.id) return { error: error?.status === 429 ? "Terlalu banyak percobaan. Tunggu beberapa menit." : "Kata sandi salah." };
  await probe.auth.signOut({ scope: "local" });
  const res = await readCard(session.familyId, accountId);
  if (res.ok) await putTicket({ user: session.userId, use: "sandi" }, 300); // boleh mendaftarkan Face ID selama 5 menit
  return res;
}

export async function startRegister(): Promise<Result<{ options: PublicKeyCredentialCreationOptionsJSON }>> {
  const session = await getSession();
  if (!(await takeTicket(session.userId, "sandi"))) return { error: "Buka dulu dengan kata sandi, lalu aktifkan Face ID." };
  const { data } = await createAdminClient().from("card_passkeys").select("id").eq("user_id", session.userId);
  const options = await generateRegistrationOptions({
    rpName: "Keuangan Keluarga", rpID: (await site()).rpID, userName: session.displayName, userID: new Uint8Array(Buffer.from(session.userId)), attestationType: "none",
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
    excludeCredentials: (data ?? []).map((k) => ({ id: k.id as string })),
  });
  await putTicket({ user: session.userId, use: "daftar", challenge: options.challenge }, 180);
  return { ok: true, options };
}

export async function finishRegister(response: RegistrationResponseJSON): Promise<Result<object>> {
  const session = await getSession();
  const ticket = await takeTicket(session.userId, "daftar");
  if (!ticket?.challenge) return { error: "Permintaan kedaluwarsa. Coba lagi." };
  const { rpID, origin } = await site();
  try {
    const v = await verifyRegistrationResponse({ response, expectedChallenge: ticket.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    if (!v.verified || !v.registrationInfo) return { error: "Face ID belum aktif. Coba lagi." };
    const c = v.registrationInfo.credential;
    const { error } = await createAdminClient().from("card_passkeys").insert({ id: c.id, user_id: session.userId, public_key: Buffer.from(c.publicKey).toString("base64url"), counter: c.counter, transports: c.transports ?? [] });
    return error ? { error: "Face ID belum tersimpan. Coba lagi." } : { ok: true };
  } catch {
    return { error: "Face ID belum aktif. Coba lagi." };
  }
}

const numberSchema = z.object({
  number: z.string().transform((v) => v.replace(/[\s-]/g, "")).pipe(z.string().regex(/^\d{8,19}$/, "Nomor berisi 8 sampai 19 angka")),
  expiry: z.string().trim().regex(/^(0[1-9]|1[0-2])\/\d{2}$/, "Masa berlaku ditulis BB/TT, mis. 08/29").nullable(),
  cvv: z.string().regex(/^\d{3,4}$/, "CVV berisi 3 atau 4 angka").nullable(),
});

/** Simpan nomor terenkripsi. 4 digit terakhir di muka kartu ikut diperbarui. */
export async function saveCardNumber(accountId: string, input: { number: string; expiry: string | null; cvv: string | null }): Promise<Result<object>> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengubah kartu." };
  if (!process.env.SUPABASE_SECRET_KEY) return { error: NOT_READY };
  const v = numberSchema.safeParse(input);
  if (!uuid.safeParse(accountId).success) return { error: "Kartu tidak ditemukan." };
  if (!v.success) return { error: v.error.issues[0].message };
  const supabase = await createClient();
  const { data: own, error: ownError } = await supabase.from("accounts").update({ last4: v.data.number.slice(-4) }).eq("id", accountId).eq("family_id", session.familyId).select("id");
  if (ownError) return { error: ownError.message };
  if (!own.length) return { error: "Kartu tidak ditemukan." };
  const { error } = await createAdminClient().from("card_secrets").upsert({ account_id: accountId, family_id: session.familyId, payload: sealCard(secret(), accountId, v.data), updated_at: new Date().toISOString() });
  if (error) return { error: NOT_READY };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCardNumber(accountId: string): Promise<Result<object>> {
  const session = await getSession();
  if (session.role !== "admin") return { error: "Hanya Administrator yang dapat mengubah kartu." };
  if (!uuid.safeParse(accountId).success) return { error: "Kartu tidak ditemukan." };
  const { error } = await createAdminClient().from("card_secrets").delete().eq("account_id", accountId).eq("family_id", session.familyId);
  if (error) return { error: NOT_READY };
  revalidatePath("/", "layout");
  return { ok: true };
}
