import Link from "next/link";
import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getAccounts, getCategories } from "@/lib/queries";
import { formatDateTime, rupiah } from "@/lib/format";
import { Alert, PageHeader } from "@/components/ui";
import { ListGroup, ListSection, RowContent } from "@/components/ios";
import { TagTile } from "@/components/app/notif-tiles";
import { InboxList, type InboxItem } from "./inbox-list";
import { ConnectPhone } from "./connect-phone";
import { SourceList } from "./source-list";
import { ConfirmFirst } from "./confirm-first";

export const metadata = { title: "Pencatatan otomatis" };

export default async function Page({ searchParams }: { searchParams: Promise<{ cek?: string }> }) {
  const { cek } = await searchParams;
  const session = await getSession();
  const supabase = await createClient();
  const [accounts, categories, keyRes, pendingRes, recentRes, sourceRes, confirmRes, h] = await Promise.all([
    getAccounts(),
    getCategories(),
    supabase.from("notification_keys").select("created_at, last_seen_at").eq("user_id", session.userId).maybeSingle(),
    supabase.from("notification_inbox").select("id, source, body, type, amount, occurred_on, description, account_id, category_id, reason, created_at").eq("status", "pending").order("created_at", { ascending: false }).limit(50),
    supabase.from("notification_inbox").select("id, source, type, amount, description, transaction_id, created_at").eq("status", "recorded").not("transaction_id", "is", null).order("created_at", { ascending: false }).limit(10),
    supabase.from("notification_sources").select("source, account_id").order("source"),
    supabase.from("notification_keys").select("confirm_first").eq("user_id", session.userId).maybeSingle(), // galat = migrasi konfirmasi belum dijalankan
    headers(),
  ]);

  if (keyRes.error || !process.env.SUPABASE_SECRET_KEY) {
    return (
      <>
        <PageHeader title="Pencatatan otomatis" />
        <Alert tone="brand" title="Belum disiapkan">
          {keyRes.error ? "Jalankan migrasi 20261231120000_notifikasi.sql di Supabase SQL Editor." : "Tambahkan SUPABASE_SECRET_KEY di Vercel, lalu Redeploy."} Langkahnya ada di README bagian Automatic recording.
        </Alert>
      </>
    );
  }

  const active = accounts.filter((a) => !a.archived_at).map((a) => ({ id: a.id, name: a.name }));
  const usable = categories.filter((c) => !c.archived_at).map((c) => ({ id: c.id, name: c.name, kind: c.kind }));
  const loose = categories.filter((c) => c.name === "Belum dikategorikan").map((c) => c.id);
  const looseRes = loose.length ? await supabase.from("transactions").select("id, category_id").eq("status", "confirmed").in("category_id", loose).limit(200) : { data: [] };
  const looseCount = new Map<string, number>();
  for (const t of looseRes.data ?? []) looseCount.set(t.category_id as string, (looseCount.get(t.category_id as string) ?? 0) + 1);

  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const endpoint = `${h.get("x-forwarded-proto")?.split(",")[0] ?? "https"}://${host}/api/notifikasi`;
  const pending = (pendingRes.data ?? []).map((p) => ({ ...p, amount: Number(p.amount) })) as InboxItem[];

  return (
    <>
      <PageHeader title="Pencatatan otomatis" description="Saat notifikasi bank atau e-wallet masuk, transaksinya tercatat sendiri." />
      <div className="mx-auto max-w-2xl space-y-7">
        {(pending.length > 0 || looseCount.size > 0) && (
          <ListSection onNavy title="Perlu dicek">
            <div className="space-y-3">
              {pending.length > 0 && (
                <div>
                  <InboxList key={cek} initialId={cek} items={pending} accounts={active} categories={usable} />
                  <p className="mt-1.5 px-4 text-xs leading-relaxed text-on-canvas-2">Belum dihitung di saldo sampai Anda memilih.</p>
                </div>
              )}
              {looseCount.size > 0 && (
                <ListGroup>
                  {[...looseCount].map(([id, n]) => (
                    <li key={id}>
                      <Link href={`/transaksi?kategori=${id}`} className="block hover:bg-ink/5">
                        <RowContent icon={<TagTile />} title={`${n} transaksi belum berkategori`} subtitle="Sudah tercatat. Pilih sekali, berikutnya diingat." chevron />
                      </Link>
                    </li>
                  ))}
                </ListGroup>
              )}
            </div>
          </ListSection>
        )}

        <ConnectPhone endpoint={endpoint} connected={!!keyRes.data} lastSeen={keyRes.data?.last_seen_at ? formatDateTime(keyRes.data.last_seen_at) : null} />

        {confirmRes.data && <ConfirmFirst on={confirmRes.data.confirm_first} />}

        {!!sourceRes.data?.length && (
          <ListSection onNavy title="Aplikasi dan akunnya" footer="Uang dari aplikasi di kiri dicatat pada akun di kanan.">
            <SourceList sources={sourceRes.data} accounts={active} />
          </ListSection>
        )}

        {!!recentRes.data?.length && (
          <ListSection onNavy title="Terakhir tercatat">
            <ListGroup>
              {recentRes.data.map((r) => (
                <li key={r.id}>
                  <Link href={`/transaksi/${r.transaction_id}`} className="block hover:bg-ink/5">
                    <RowContent title={r.description ?? "Transaksi"} subtitle={`${r.source} · ${formatDateTime(r.created_at)}`} value={`${r.type === "income" ? "+" : "−"}${rupiah(r.amount)}`} chevron />
                  </Link>
                </li>
              ))}
            </ListGroup>
          </ListSection>
        )}
      </div>
    </>
  );
}
