import { getAccounts } from "@/lib/queries";
import { rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL } from "@/lib/types";
import { ButtonLink, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata = { title: "Utang & Cicilan" };

export default async function Page() {
  const accounts = (await getAccounts()).filter((a) => a.is_liability && !a.archived_at);
  const total = accounts.reduce((s, a) => s + Math.max(0, -a.balance), 0);
  return (
    <>
      <PageHeader title="Utang & Cicilan" description="Kartu kredit dan pinjaman dicatat sebagai kewajiban, terpisah dari saldo tersedia." />
      <div className="space-y-5">
        <Card>
          <CardHeader title="Total utang saat ini" />
          <p className="num font-display text-3xl font-extrabold text-warn">{rupiah(total)}</p>
          {accounts.length ? (
            <ul className="mt-4 divide-y divide-line">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><strong>{a.name}</strong> <span className="text-ink-2">· {ACCOUNT_KIND_LABEL[a.kind]}</span></span>
                  <span className="num font-semibold">{rupiah(Math.max(0, -a.balance))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4"><EmptyState title="Belum ada kartu kredit atau pinjaman" action={<ButtonLink href="/pengaturan" variant="secondary">Tambah di Pengaturan</ButtonLink>} /></div>
          )}
          <p className="mt-4 text-sm text-ink-2">Belanja dengan kartu kredit = pengeluaran dari akun kartu (utang naik). Membayar tagihan kartu = transfer dari rekening ke kartu (utang turun, tidak dihitung dua kali).</p>
        </Card>
        <ComingSoon phase="Tahap 2" points={["Detail pinjaman: pokok, bunga, tenor, cicilan bulanan", "Riwayat pembayaran per utang", "Perkiraan tanggal lunas", "Ringkasan tagihan kartu kredit per periode"]} />
      </div>
    </>
  );
}
