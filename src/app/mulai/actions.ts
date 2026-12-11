"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type OnboardState = { error?: string } | undefined;

const nameSchema = z.string().trim().min(1, "Wajib diisi").max(60, "Terlalu panjang");

export async function createFamily(_: OnboardState, formData: FormData): Promise<OnboardState> {
  const family = nameSchema.safeParse(formData.get("family_name"));
  const display = nameSchema.safeParse(formData.get("display_name"));
  if (!family.success || !display.success) return { error: "Nama keluarga dan nama Anda wajib diisi." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_family", { p_family_name: family.data, p_display_name: display.data });
  if (error) return { error: error.message };
  redirect("/pengaturan?baru=1");
}

export async function acceptInvite(_: OnboardState, formData: FormData): Promise<OnboardState> {
  const display = nameSchema.safeParse(formData.get("display_name"));
  const inviteId = z.string().uuid().safeParse(formData.get("invite_id"));
  if (!display.success || !inviteId.success) return { error: "Nama Anda wajib diisi." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { p_invite_id: inviteId.data, p_display_name: display.data });
  if (error) return { error: error.message };
  redirect("/");
}
