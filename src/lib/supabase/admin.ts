import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Klien dengan kunci rahasia: MELEWATI RLS. Hanya untuk rute tanpa sesi login: webhook WhatsApp dan penerima notifikasi.
 * Setiap kueri wajib menyaring family_id / user_id sendiri.
 */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
