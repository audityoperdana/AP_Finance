import { PageHeader } from "@/components/ui";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata = { title: "Tujuan Tabungan" };

export default function Page() {
  return (
    <>
      <PageHeader title="Tujuan Tabungan" description="Dana darurat, pendidikan anak, liburan, kendaraan, renovasi, pensiun." />
      <ComingSoon phase="Tahap 2" points={["Target, tanggal target, dan akun tabungan yang terhubung", "Progres %, sisa dana, dan setoran bulanan yang dibutuhkan", "Dihitung dari saldo tabungan nyata, tanpa menghitung dua kali"]} />
    </>
  );
}
