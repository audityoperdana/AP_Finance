import { redirect } from "next/navigation";

/** Kartu dan rekening sekarang menyatu dengan kartu saldo di Beranda. Tautan lama tetap jalan. */
export default async function Page({ searchParams }: { searchParams: Promise<{ akun?: string }> }) {
  const { akun } = await searchParams;
  redirect(akun && /^[0-9a-f-]{36}$/i.test(akun) ? `/?akun=${akun}` : "/?akun=semua");
}
