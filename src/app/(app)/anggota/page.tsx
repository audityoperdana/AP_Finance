import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getMembers } from "@/lib/queries";
import { formatDate, formatDateTime, rupiah } from "@/lib/format";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { InviteForm, RevokeButton, RoleSelect } from "./forms";

export const metadata = { title: "Anggota Keluarga" };

export default async function Page() {
  const session = await getSession();
  const supabase = await createClient();
  const members = await getMembers();
  const isAdmin = session.role === "admin";
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(new Date());
  const [{ data: invites }, { data: monthTx }] = await Promise.all([
    isAdmin ? supabase.from("family_invites").select("id, email, role, created_at").is("accepted_at", null).order("created_at") : Promise.resolve({ data: [] as { id: string; email: string; role: string; created_at: string }[] }),
    supabase.from("transactions").select("paid_by, created_by, type, amount").eq("status", "confirmed").gte("occurred_on", `${month}-01`),
  ]);

  const stats = new Map<string, { recorded: number; expense: number; income: number }>();
  for (const t of monthTx ?? []) {
    const rec = stats.get(t.created_by) ?? { recorded: 0, expense: 0, income: 0 };
    rec.recorded += 1;
    stats.set(t.created_by, rec);
    const payer = t.paid_by ?? t.created_by;
    const p = stats.get(payer) ?? { recorded: 0, expense: 0, income: 0 };
    if (t.type === "expense") p.expense += Number(t.amount);
    if (t.type === "income") p.income += Number(t.amount);
    stats.set(payer, p);
  }

  return (
    <>
      <PageHeader title="Anggota Keluarga" description="Setiap anggota masuk dengan akunnya sendiri. Semua transaksi mencatat siapa yang mencatat dan siapa yang membayar." />
      <div className="space-y-5">
        <Card>
          <CardHeader title="Anggota" subtitle="Bulan ini" />
          <ul className="divide-y divide-line">
            {members.map((m) => {
              const s = stats.get(m.user_id);
              return (
                <li key={m.user_id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="grid size-11 place-items-center rounded-[10px] bg-brand-soft font-display font-bold text-brand" aria-hidden>{m.display_name.slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{m.display_name} {m.user_id === session.userId && <span className="text-sm font-normal text-ink-2">(Anda)</span>}</p>
                    <p className="text-xs text-ink-2">Bergabung {formatDate(m.joined_at.slice(0, 10))} · {s?.recorded ?? 0} transaksi dicatat · keluar {rupiah(s?.expense ?? 0)} · masuk {rupiah(s?.income ?? 0)}</p>
                  </div>
                  {isAdmin && m.user_id !== session.userId ? <RoleSelect userId={m.user_id} role={m.role} /> : <Badge tone={m.role === "admin" ? "brand" : "neutral"}>{m.role === "admin" ? "Administrator" : "Anggota"}</Badge>}
                </li>
              );
            })}
          </ul>
        </Card>

        {isAdmin && (
          <Card>
            <CardHeader title="Undang anggota" subtitle="Administrator: akses penuh, kelola anggota, akun, dan anggaran. Anggota: catat transaksi dan lihat dasbor bersama." />
            <InviteForm />
            {(invites ?? []).length > 0 && (
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
                {(invites ?? []).map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span><strong>{i.email}</strong> · {i.role === "admin" ? "Administrator" : "Anggota"} · menunggu sejak {formatDateTime(i.created_at)}</span>
                    <RevokeButton id={i.id} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
