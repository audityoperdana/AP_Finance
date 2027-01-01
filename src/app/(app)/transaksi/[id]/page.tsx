import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { getAccounts, getCategories, getMembers, memberName } from "@/lib/queries";
import { formatDate, formatDateTime, rupiah } from "@/lib/format";
import { TXN_TYPE_LABEL, type Transaction } from "@/lib/types";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { TransactionForm } from "@/components/app/transaction-form";
import { StatusForm } from "./status-form";

export const metadata = { title: "Detail transaksi" };

type AuditRow = { id: number; action: string; changed_by: string | null; changed_at: string; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null };

const FIELD_LABEL: Record<string, string> = {
  amount: "Nominal", occurred_on: "Tanggal", account_id: "Akun", to_account_id: "Akun tujuan", category_id: "Kategori", type: "Jenis",
  description: "Catatan", payment_method: "Metode bayar", paid_by: "Dilakukan oleh", status: "Status", cancel_reason: "Alasan batal",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await getSession();
  const supabase = await createClient();
  const [{ data: txn }, { data: audit }, accounts, categories, members] = await Promise.all([
    supabase.from("transactions").select("*").eq("id", id).maybeSingle(),
    supabase.from("audit_log").select("id, action, changed_by, changed_at, old_data, new_data").eq("table_name", "transactions").eq("row_id", id).order("changed_at", { ascending: false }),
    getAccounts(),
    getCategories(),
    getMembers(),
  ]);
  if (!txn) notFound();
  const t = txn as Transaction;
  const cancelled = t.status === "cancelled";

  const display = (field: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "—";
    if (field === "amount") return rupiah(Number(v));
    if (field === "occurred_on") return formatDate(String(v));
    if (field === "account_id" || field === "to_account_id") return accounts.find((a) => a.id === v)?.name ?? "—";
    if (field === "category_id") return categories.find((c) => c.id === v)?.name ?? "—";
    if (field === "paid_by") return memberName(members, String(v));
    if (field === "type") return TXN_TYPE_LABEL[v as keyof typeof TXN_TYPE_LABEL] ?? String(v);
    if (field === "status") return v === "cancelled" ? "Dibatalkan" : "Terkonfirmasi";
    return String(v);
  };

  const ACTION_LABEL: Record<string, string> = { insert: "Dicatat", update: "Diubah", cancel: "Dibatalkan", restore: "Dipulihkan", delete: "Dihapus" };

  return (
    <>
      <Link href="/transaksi" className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-on-canvas hover:underline"><ArrowLeft size={16} aria-hidden />Kembali ke transaksi</Link>
      <PageHeader
        title={`${TXN_TYPE_LABEL[t.type]} ${rupiah(t.amount)}`}
        description={`Dicatat oleh ${memberName(members, t.created_by)} pada ${formatDateTime(t.created_at)}`}
        action={cancelled ? <Badge tone="neg">Dibatalkan{t.cancel_reason ? `: ${t.cancel_reason}` : ""}</Badge> : <Badge tone="pos">Terkonfirmasi</Badge>}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader title="Koreksi transaksi" subtitle="Perubahan langsung memperbarui saldo, anggaran, dan laporan." />
          <TransactionForm accounts={accounts} categories={categories} members={members} currentUserId={session.userId} initial={t} />
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title={cancelled ? "Pulihkan" : "Batalkan"} />
            <StatusForm id={t.id} cancelled={cancelled} />
          </Card>
          <Card>
            <CardHeader title="Riwayat perubahan" subtitle="Tercatat otomatis, tidak dapat diubah." />
            <ol className="relative space-y-4 border-l border-line pl-4">
              {((audit ?? []) as AuditRow[]).map((a) => {
                const changes =
                  a.action !== "insert" && a.old_data && a.new_data
                    ? Object.keys(FIELD_LABEL).filter((k) => JSON.stringify(a.old_data![k]) !== JSON.stringify(a.new_data![k]))
                    : [];
                return (
                  <li key={a.id} className="text-sm">
                    <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-brand" aria-hidden />
                    <p className="font-semibold">{ACTION_LABEL[a.action] ?? a.action} · {memberName(members, a.changed_by)}</p>
                    <p className="text-xs text-ink-2">{formatDateTime(a.changed_at)}</p>
                    {changes.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-xs">
                        {changes.map((k) => (
                          <li key={k}><span className="text-ink-2">{FIELD_LABEL[k]}:</span> <span className="line-through text-ink-3">{display(k, a.old_data![k])}</span> → <strong>{display(k, a.new_data![k])}</strong></li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
