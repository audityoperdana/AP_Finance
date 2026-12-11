import { PageHeader } from "@/components/ui";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata = { title: "Tagihan & Pembayaran" };

export default function Page() {
  return (
    <>
      <PageHeader title="Tagihan & Pembayaran" description="Listrik, air, internet, sekolah, asuransi, KPR, cicilan, kartu kredit, langganan." />
      <ComingSoon phase="Tahap 2" points={["Jadwal berulang dan tanggal jatuh tempo", "Status: akan datang, lunas, terlambat", "Tandai lunas langsung membuat transaksinya", "Transaksi berulang otomatis (gaji, langganan)"]} />
    </>
  );
}
