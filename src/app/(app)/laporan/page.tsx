import { Download } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { addMonths, currentMonthKey, monthLabel, monthStart, rupiah, todayJakarta } from "@/lib/format";
import { Card, CardHeader, EmptyState, Input, Label, PageHeader, Button } from "@/components/ui";
import { ReportCharts } from "./charts";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata = { title: "Laporan" };

export default async function Page() {
  const supabase = await createClient();
  const month = currentMonthKey();
  const from = monthStart(addMonths(month, -11));
  const { data } = await supabase.from("monthly_summary").select("month, income, expense, txn_count").gte("month", from).order("month", { ascending: false });
  const rows = (data ?? []).map((r) => ({ key: String(r.month).slice(0, 7), income: Number(r.income), expense: Number(r.expense), count: Number(r.txn_count) }));
  const tot = rows.reduce((s, r) => ({ income: s.income + r.income, expense: s.expense + r.expense }), { income: 0, expense: 0 });

  return (
    <>
      <PageHeader title="Laporan" description="Ringkasan bulanan dari transaksi terkonfirmasi. Transfer antar akun tidak dihitung." />
      <div className="space-y-5">
        <ReportCharts />
        <Card>
          <CardHeader title="Ringkasan 12 bulan terakhir" />
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-ink-2">
                    <th scope="col" className="py-2 font-semibold">Bulan</th>
                    <th scope="col" className="py-2 text-right font-semibold">Pemasukan</th>
                    <th scope="col" className="py-2 text-right font-semibold">Pengeluaran</th>
                    <th scope="col" className="py-2 text-right font-semibold">Selisih</th>
                    <th scope="col" className="py-2 text-right font-semibold">Rasio tabung</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const net = r.income - r.expense;
                    return (
                      <tr key={r.key} className="border-b border-line">
                        <th scope="row" className="py-2 text-left font-medium">{monthLabel(r.key)}</th>
                        <td className="num py-2 text-right text-pos">{rupiah(r.income)}</td>
                        <td className="num py-2 text-right text-neg">{rupiah(r.expense)}</td>
                        <td className={`num py-2 text-right font-semibold ${net < 0 ? "text-neg" : ""}`}>{rupiah(net)}</td>
                        <td className="num py-2 text-right">{r.income > 0 ? `${Math.round((net / r.income) * 100)}%` : "—"}</td>
                      </tr>
                    );
                  })}
                  <tr>
                    <th scope="row" className="py-2 text-left font-bold">Total</th>
                    <td className="num py-2 text-right font-bold">{rupiah(tot.income)}</td>
                    <td className="num py-2 text-right font-bold">{rupiah(tot.expense)}</td>
                    <td className="num py-2 text-right font-bold">{rupiah(tot.income - tot.expense)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="Belum ada data" body="Laporan muncul setelah transaksi pertama dicatat." />
          )}
        </Card>

        <Card>
          <CardHeader title="Ekspor transaksi (CSV)" subtitle="Untuk cadangan data atau dibuka di Excel / Google Sheets." />
          <form action="/api/ekspor/transaksi" method="get" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <div><Label htmlFor="dari">Dari</Label><Input id="dari" name="dari" type="date" defaultValue={from} required /></div>
            <div><Label htmlFor="sampai">Sampai</Label><Input id="sampai" name="sampai" type="date" defaultValue={todayJakarta()} required /></div>
            <div className="flex items-end"><Button type="submit" className="w-full"><Download size={18} aria-hidden />Unduh CSV</Button></div>
          </form>
        </Card>

        <ComingSoon phase="Tahap 3" points={["Laporan harian, mingguan, kategori, tahunan, tabungan, utang, dan kinerja anggaran", "Ekspor Excel dan PDF", "Skor Kesehatan Keuangan keluarga"]} />
      </div>
    </>
  );
}
