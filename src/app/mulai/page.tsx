import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/(auth)/actions";
import { AcceptInviteForm, CreateFamilyForm } from "./onboard-forms";

export const metadata = { title: "Mulai" };

export default async function Page() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/masuk");
  const { data: member } = await supabase.from("family_members").select("family_id").eq("user_id", user.id).maybeSingle();
  if (member) redirect("/");

  const { data: invites } = await supabase.rpc("my_pending_invite");
  const invite = (invites as { invite_id: string; family_name: string }[] | null)?.[0];

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-hero text-white" aria-hidden><Wallet size={20} /></span>
          <span className="font-display text-lg font-extrabold">Keuangan Keluarga</span>
        </div>
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-sm">
          <h1 className="font-display mb-1 text-xl font-extrabold">{invite ? "Undangan keluarga" : "Siapkan ruang keluarga"}</h1>
          <p className="mb-5 text-sm text-ink-2">Masuk sebagai {user.email}</p>
          {invite ? <AcceptInviteForm inviteId={invite.invite_id} familyName={invite.family_name} /> : <CreateFamilyForm />}
        </div>
        <form action={signOut} className="mt-4 text-center">
          <button className="text-sm font-semibold text-brand underline-offset-2 hover:underline">Keluar</button>
        </form>
      </div>
    </main>
  );
}
