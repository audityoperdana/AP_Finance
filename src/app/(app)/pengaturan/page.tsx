import { getSession } from "@/lib/session";
import { getAccounts, getCategories, getMembers, memberName } from "@/lib/queries";
import { rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL } from "@/lib/types";
import { Alert, Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { AccountForm, ArchiveButton, CategoryForm, ProfileForm } from "./forms";

export const metadata = { title: "Pengaturan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ baru?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const [accounts, categories, members] = await Promise.all([getAccounts(), getCategories(), getMembers()]);
  const isAdmin = session.role === "admin";
  const groups = {
    income: [...new Set(categories.filter((c) => c.kind === "income").map((c) => c.group_name))],
    expense: [...new Set(categories.filter((c) => c.kind === "expense").map((c) => c.group_name))],
  };

  return (
    <>
      <PageHeader title="Pengaturan" description="Akun dan saldo, kategori, serta profil Anda." />
      {sp.baru && accounts.length === 0 && (
        <div className="mb-5">
          <Alert tone="brand" title="Ruang keluarga siap">Langkah berikutnya: tambahkan akun beserta saldo nyata hari ini, lalu undang pasangan di menu Anggota Keluarga.</Alert>
        </div>
      )}

      <div className="space-y-5">
        <Card id="akun">
          <CardHeader title="Akun & saldo" subtitle="Uang tunai, rekening bank, dompet digital, tabungan, kartu kredit, dan pinjaman." />
          {accounts.length > 0 && (
            <div className="mb-5 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-ink-2">
                    <th scope="col" className="py-2 font-semibold">Nama</th>
                    <th scope="col" className="py-2 font-semibold">Jenis</th>
                    <th scope="col" className="py-2 font-semibold">Pemilik</th>
                    <th scope="col" className="py-2 text-right font-semibold">Saldo / utang</th>
                    {isAdmin && <th scope="col" className="py-2"><span className="sr-only">Aksi</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr key={a.id} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 text-left font-medium">{a.name} {a.archived_at && <Badge>Arsip</Badge>}</th>
                      <td className="py-2">{ACCOUNT_KIND_LABEL[a.kind]}</td>
                      <td className="py-2 text-ink-2">{a.owner_user_id ? memberName(members, a.owner_user_id) : "Bersama"}</td>
                      <td className="num py-2 text-right font-semibold">
                        {a.is_liability ? <span className="text-warn">Utang {rupiah(Math.max(0, -a.balance))}</span> : <span className={a.balance < 0 ? "text-neg" : ""}>{rupiah(a.balance)}</span>}
                        {a.kind === "credit_card" && a.credit_limit ? <span className="block text-xs font-normal text-ink-2">Sisa limit {rupiah(a.credit_limit + Math.min(0, a.balance))}</span> : null}
                      </td>
                      {isAdmin && <td className="py-2 text-right"><ArchiveButton id={a.id} archived={!!a.archived_at} kind="account" /></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {isAdmin ? (
            <>
              <h3 className="mb-3 font-display font-bold">Tambah akun</h3>
              <AccountForm members={members} />
            </>
          ) : (
            <p className="text-sm text-ink-2">Hanya Administrator yang dapat menambah atau mengarsipkan akun.</p>
          )}
        </Card>

        <Card id="kategori">
          <CardHeader title="Kategori" subtitle="Kategori yang diarsipkan disembunyikan dari formulir, tetapi transaksi lamanya tetap utuh." />
          <div className="mb-5"><CategoryForm groups={groups} /></div>
          <div className="grid gap-5 md:grid-cols-2">
            {(["expense", "income"] as const).map((kind) => (
              <div key={kind}>
                <h3 className="mb-2 font-display font-bold">{kind === "expense" ? "Pengeluaran" : "Pemasukan"}</h3>
                {groups[kind].map((g) => (
                  <div key={g} className="mb-3">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-3">{g}</p>
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {categories.filter((c) => c.kind === kind && c.group_name === g).map((c) => (
                        <li key={c.id} className="flex min-h-11 items-center justify-between gap-2 px-3 text-sm">
                          <span className={c.archived_at ? "text-ink-3 line-through" : ""}>{c.name}{!c.is_system && <Badge tone="brand" className="ml-2">Kustom</Badge>}</span>
                          {isAdmin && <ArchiveButton id={c.id} archived={!!c.archived_at} kind="category" />}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Profil" subtitle={`${session.email} · ${isAdmin ? "Administrator" : "Anggota"}`} />
          <ProfileForm displayName={session.displayName} />
        </Card>

        <Card>
          <CardHeader title="Pengaturan regional" />
          <dl className="grid gap-2 text-sm sm:grid-cols-4">
            <div><dt className="text-ink-2">Bahasa</dt><dd className="font-semibold">Bahasa Indonesia</dd></div>
            <div><dt className="text-ink-2">Mata uang</dt><dd className="font-semibold">Rupiah (IDR)</dd></div>
            <div><dt className="text-ink-2">Zona waktu</dt><dd className="font-semibold">Asia/Jakarta (WIB)</dd></div>
            <div><dt className="text-ink-2">Format tanggal</dt><dd className="font-semibold">DD/MM/YYYY</dd></div>
          </dl>
        </Card>
      </div>
    </>
  );
}
