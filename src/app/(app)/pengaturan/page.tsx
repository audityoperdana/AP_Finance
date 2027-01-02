import Link from "next/link";
import { ThemePicker } from "@/components/app/theme";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getAccounts, getBrands, getCategories, getMembers } from "@/lib/queries";
import { Alert, PageHeader } from "@/components/ui";
import { ListGroup, ListSection, RowContent } from "@/components/ios";
import { BellTile, MicTile } from "@/components/app/notif-tiles";
import { ProfileForm } from "./forms";
import { AccountList } from "./account-list";
import { CategoryManager } from "./category-manager";
import { WhatsappLink } from "./whatsapp-link";
import { whatsappNumber } from "@/lib/whatsapp/config";

export const metadata = { title: "Pengaturan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ baru?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const supabase = await createClient();
  const [accounts, categories, members, brands, usageRes, waRes] = await Promise.all([
    getAccounts(),
    getCategories(),
    getMembers(),
    getBrands(),
    supabase.from("category_usage").select("category_id, txn_count"),
    supabase.from("whatsapp_links").select("wa_id, linked_at, default_account_id").eq("user_id", session.userId).maybeSingle(),
  ]);
  const isAdmin = session.role === "admin";
  // Jika migrasi terbaru belum dijalankan, view belum ada: anggap 0 (hapus tetap dijaga foreign key).
  const usage: Record<string, number> = Object.fromEntries((usageRes.data ?? []).map((u) => [u.category_id as string, Number(u.txn_count)]));
  const botNumber = waRes.error ? null : whatsappNumber(); // null = belum disiapkan (kunci atau migrasi belum ada)
  const wa = waRes.data;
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
          <AccountList accounts={accounts} brands={brands} members={members} isAdmin={isAdmin} ownerNames={ownerNames} />
        </ListSection>

        <section id="kategori" className="scroll-mt-20">
          <h2 className="mb-2 px-4 font-display text-lg font-semibold text-on-canvas">Kategori</h2>
          <CategoryManager categories={categories} usage={usage} isAdmin={isAdmin} />
        </section>

        <ListSection onNavy title="Cara mencatat">
          <ListGroup>
            <li>
              <Link href="/otomatis" className="block hover:bg-ink/5">
                <RowContent icon={<BellTile />} title="Dari notifikasi bank" subtitle="Transaksi tercatat sendiri saat notifikasi masuk" chevron />
              </Link>
            </li>
            <li>
              <Link href="/suara" className="block hover:bg-ink/5">
                <RowContent icon={<MicTile />} title="Dengan suara" subtitle="Ucapkan, cek, simpan. Bisa lewat tombol Aksi atau Siri" chevron />
              </Link>
            </li>
          </ListGroup>
        </ListSection>

        {(botNumber || isAdmin) && (
          <ListSection onNavy title="WhatsApp" footer={botNumber ? "Contoh chat: bayar bensin 300rb. Sebut akun lain bila perlu: bensin 300rb pakai BCA." : "Langkah menyalakannya ada di README bagian WhatsApp."}>
            {botNumber ? (
              <WhatsappLink
                botNumber={botNumber}
                linked={wa?.linked_at ? { label: wa.wa_id ? `+${wa.wa_id}` : "Akun WhatsApp Anda" } : null}
                accountId={wa?.default_account_id ?? null}
                accounts={accounts.filter((a) => !a.archived_at).map((a) => ({ id: a.id, name: a.name }))}
              />
            ) : (
              <ListGroup><li><RowContent title="Catat lewat WhatsApp" value="Belum aktif" /></li></ListGroup>
            )}
          </ListSection>
        )}

        <ListSection onNavy title="Profil" footer={`${session.email} · ${isAdmin ? "Administrator" : "Anggota"}`}>
          <ProfileForm displayName={session.displayName} />
        </ListSection>

        <ListSection onNavy title="Tampilan">
          <div className="space-y-3">
            <ThemePicker />
            <ListGroup>
              <li><Link href="/pengaturan/logo" className="block hover:bg-brand-soft"><RowContent title="Pustaka logo" subtitle="Bank, dompet digital, dan aplikasi" chevron /></Link></li>
            </ListGroup>
          </div>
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
