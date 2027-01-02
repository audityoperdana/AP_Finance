import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export interface SessionContext {
  userId: string;
  email: string;
  familyId: string;
  familyName: string;
  role: Role;
  displayName: string;
}

/** Pengguna yang sudah masuk + keluarganya. Arahkan ke onboarding bila belum punya keluarga. */
export const getSession = cache(async (): Promise<SessionContext> => {
  const supabase = await createClient();
  // Middleware sudah menanyakan sesi ini ke Supabase di permintaan yang sama; di sini cukup tanda tangan tokennya yang diperiksa, tanpa perjalanan jaringan kedua.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  if (!user) redirect("/masuk");

  const { data: member } = await supabase
    .from("family_members")
    .select("family_id, role, display_name, families(name)")
    .eq("user_id", user.sub)
    .maybeSingle();

  if (!member) redirect("/mulai");

  const fam = member.families as unknown as { name: string } | null;
  return {
    userId: user.sub,
    email: user.email ?? "",
    familyId: member.family_id,
    familyName: fam?.name ?? "Keluarga",
    role: member.role as Role,
    displayName: member.display_name,
  };
});
