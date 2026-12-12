import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getAccounts, getCategories, getMembers } from "@/lib/queries";
import { Alert, PageHeader } from "@/components/ui";
import { ListGroup, ListSection, RowContent } from "@/components/ios";
import { ProfileForm } from "./forms";
import { AccountList } from "./account-list";
import { CategoryManager } from "./category-manager";

export const metadata = { title: "Pengaturan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ baru?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const supabase = await createClient();
  const [accounts, categories, members, usageRes] = await Promise.all([
    getAccounts(),
    getCategories(),
    getMembers(),
    supabase.from("category_usage").select("category_id, txn_count"),
  ]);
  const isAdmin = session.role === "admin";
  // Jika migrasi terbaru belum dijalankan, view belum ada: anggap 0 (hapus tetap dijaga foreign key).
  const usage: Record<string, number> = Object.fromEntries((usageRes.data ?? []).map((u) => [u.category_id as string, Number(u.txn_count)]));
  const ownerNames = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));

  return (
    <>
      <PageHeader title="Pengaturan" />
      {sp.baru && accounts.length === 0 && (
        <div className="mb-5">
          <Alert tone="brand" title="Ruang keluarga siap">Langkah berikutnya: tambahkan akun beserta saldo nyata hari ini, lalu undang pasangan di menu Anggota Keluarga.</Alert>
        </div>
      )}

      <div className="mx-auto max-w-2xl space-y-7">
        <ListSection
          onNavy
          title="Akun & saldo"
          footer={isAdmin ? "Geser akun ke kiri untuk mengarsipkan. Akun yang diarsipkan tetap menyimpan riwayatnya." : "Hanya Administrator yang dapat menambah atau mengarsipkan akun."}
        >
          <div id="akun" className="scroll-mt-20" />
          <AccountList accounts={accounts} members={members} isAdmin={isAdmin} ownerNames={ownerNames} />
        </ListSection>

        <section id="kategori" className="scroll-mt-20">
          <h2 className="mb-2 px-4 font-display text-lg font-semibold text-white">Kategori</h2>
          <CategoryManager categories={categories} usage={usage} isAdmin={isAdmin} />
        </section>

        <ListSection onNavy title="Profil" footer={`${session.email} · ${isAdmin ? "Administrator" : "Anggota"}`}>
          <ProfileForm displayName={session.displayName} />
        </ListSection>

        <ListSection onNavy title="Wilayah">
          <ListGroup>
            <li><RowContent title="Bahasa" value="Bahasa Indonesia" /></li>
            <li><RowContent title="Mata uang" value="Rupiah (IDR)" /></li>
            <li><RowContent title="Zona waktu" value="WIB (Asia/Jakarta)" /></li>
            <li><RowContent title="Format tanggal" value="DD/MM/YYYY" /></li>
          </ListGroup>
        </ListSection>
      </div>
    </>
  );
}
