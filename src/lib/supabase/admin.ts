import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Klien dengan kunci rahasia: MELEWATI RLS. Hanya untuk webhook WhatsApp, pengingat harian, dan penerima notifikasi, yang tidak punya sesi login.
 * Setiap kueri wajib menyaring family_id / user_id sendiri.
 */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
