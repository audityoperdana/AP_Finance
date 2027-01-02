import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBillViews, type Bill, type BillPayment } from "../src/lib/bills";
import { countdown, cycleLabel, cycleOf, indexPayments, monthlyCost, needsAttention, nextOccurrence, occurrencesIn, openOccurrences, payRows, previewDates, reviewFacts, spendByMonth, spendByYear } from "../src/lib/subscriptions";

const bill = (o: Partial<Bill> = {}): Bill => ({
  id: "n", kind: "subscription", name: "Netflix", provider: null, amount: 100, due_day: 10, start_month: "2026-01-01", total_instalments: null, category_id: "c",
  liability_account_id: null, pay_from_account_id: null, notes: null, archived_at: null, brand: "netflix", frequency: "monthly", paused_at: null, active_from: null, ...o,
});
const pay = (period: string, amount = 100, bill_id = "n"): BillPayment => ({ id: period, bill_id, period, amount, paid_on: period, transaction_id: null });
const none = indexPayments([]);

test("tanggal 31 jatuh di hari terakhir bulan pendek, termasuk kabisat", () => {
  const b = bill({ due_day: 31 });
  assert.equal(occurrencesIn([b], none, "2027-02", "2027-01-01")[0].date, "2027-02-28");
  assert.equal(occurrencesIn([b], none, "2028-02", "2027-01-01")[0].date, "2028-02-29");
});

test("empat status kalender", () => {
  const s = (today: string, p = none) => occurrencesIn([bill()], p, "2026-05", today)[0].status;
  assert.equal(s("2026-05-09"), "upcoming");
  assert.equal(s("2026-05-10"), "today");
  assert.equal(s("2026-05-11"), "overdue");
  assert.equal(s("2026-05-11", indexPayments([pay("2026-05-01")])), "paid");
});

test("tahunan hanya muncul di bulan tagihannya", () => {
  const b = bill({ frequency: "yearly", start_month: "2026-03-01" });
  assert.equal(occurrencesIn([b], none, "2027-02", "2026-04-01").length, 0);
  assert.equal(occurrencesIn([b], none, "2027-03", "2026-04-01").length, 1);
  assert.equal(nextOccurrence(b, indexPayments([pay("2026-03-01")]), "2026-04-01")?.date, "2027-03-10");
});

test("jadwal berikutnya melewati pergantian tahun", () => {
  const b = bill({ start_month: "2026-12-01", due_day: 2 });
  const next = nextOccurrence(b, indexPayments([pay("2026-12-01")]), "2026-12-31");
  assert.equal(next?.date, "2027-01-02");
  assert.equal(next?.daysLeft, 2);
});

test("mulai di masa depan", () => {
  assert.equal(nextOccurrence(bill({ start_month: "2028-06-01" }), none, "2026-12-31")?.date, "2028-06-10");
});

test("dijeda: tidak ditagih, riwayat lunas tetap ada; dilanjutkan: tidak jadi terlambat", () => {
  const paid = indexPayments([pay("2026-01-01")]);
  const paused = bill({ paused_at: "2026-02-01" });
  assert.deepEqual(openOccurrences(paused, paid, "2026-05-20"), []);
  assert.equal(occurrencesIn([paused], paid, "2026-01", "2026-05-20").length, 1);
  const resumed = bill({ active_from: "2026-05-20" });
  assert.deepEqual(openOccurrences(resumed, paid, "2026-05-20").map((o) => o.date), ["2026-06-10"]);
});

test("perlu perhatian: terlambat dan maksimal 7 hari lagi", () => {
  const at = (today: string) => needsAttention([bill({ start_month: "2026-05-01" })], none, today).map((o) => o.daysLeft);
  assert.deepEqual(at("2026-05-02"), []);
  assert.deepEqual(at("2026-05-03"), [7]);
  assert.deepEqual(at("2026-05-12"), [-2]);
});

test("grafik memisahkan yang dibayar dan yang terjadwal", () => {
  const bills = [bill({ start_month: "2026-11-01" }), bill({ id: "y", frequency: "yearly", amount: 1200, start_month: "2026-12-01" })];
  const paid = indexPayments([pay("2026-11-01", 90)]);
  const m = spendByMonth(bills, paid, 2026, "2026-12-01");
  assert.deepEqual(m[10], { key: "2026-11", paid: 90, planned: 0 });
  assert.deepEqual(m[11], { key: "2026-12", paid: 0, planned: 1300 });
  assert.deepEqual(spendByYear(bills, paid, [2026, 2027], "2026-12-01"), [{ key: "2026", paid: 90, planned: 1300 }, { key: "2027", paid: 0, planned: 2400 }]);
});

test("halaman Tagihan & Beranda mengabaikan yang dijeda dan tahunan di bulan lain", () => {
  const ids = (b: Bill) => buildBillViews([b], [], "2026-05").length;
  assert.equal(ids(bill()), 1);
  assert.equal(ids(bill({ paused_at: "2026-04-01" })), 0);
  assert.equal(ids(bill({ frequency: "yearly", start_month: "2026-03-01" })), 0);
  assert.equal(ids(bill({ start_month: "2026-09-01" })), 1); // "Belum mulai" tetap tampil seperti sebelumnya
});

test("hitung mundur", () => {
  assert.deepEqual([0, 1, 7, -2].map(countdown), ["Hari ini", "Besok", "7 hari lagi", "Terlambat 2 hari"]);
});

test("pengingat tepat di H-7, H-3, H-1, melewati pergantian bulan", async () => {
  const { dueReminders, reminderText } = await import("../src/lib/reminders");
  const b = bill({ start_month: "2027-01-01", due_day: 2 });
  const days = ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
  assert.deepEqual(days.filter((d) => dueReminders([b], none, d).length), ["2026-12-26", "2026-12-30", "2027-01-01"]);
  assert.equal(dueReminders([b], indexPayments([pay("2027-01-01")]), "2027-01-01").length, 0);
  assert.equal(dueReminders([{ ...b, paused_at: "2026-12-01" }], none, "2027-01-01").length, 0);
  const [o] = dueReminders([b], none, "2027-01-01");
  assert.equal(reminderText(o, "BCA Ayah").title, "Netflix jatuh tempo besok");
  assert.match(reminderText(o, "BCA Ayah").body, /100 akan ditarik dari BCA Ayah pada 02\/01\/2027/);
});

test("angka besar di Tinjau langganan mengikuti keadaan tagihan", () => {
  const paid = indexPayments([pay("2026-01-01"), pay("2026-02-01")]);
  const h = (today: string, p = paid, o: Partial<Bill> = {}, count = true) => reviewFacts(bill(o), p, today, count).headline;
  assert.deepEqual([h("2026-03-15").value, h("2026-03-15").graphic], ["5 hari", "timeline"]); // lewat tanggal 10
  assert.equal(h("2026-03-10").value, "Hari ini");
  assert.equal(h("2026-03-06").value, "4 hari");
  assert.equal(h("2026-02-20").value, "2 kali");
  assert.equal(h("2026-02-20", paid, { amount: 100_000 }, false).value, "1,2 jt");
  const f = reviewFacts(bill(), indexPayments([pay("2026-01-01", 90), pay("2026-01-01", 5, "lain")]), "2026-01-20");
  assert.deepEqual([f.paidCount, f.paidTotal, f.yearly, f.next?.date], [1, 90, 1200, "2026-02-10"]);
});

test("siklus bulanan: tiap 3 dan 6 bulan, melewati pergantian tahun", () => {
  const b = bill({ start_month: "2026-11-01", due_day: 31, cycle_unit: "month", cycle_count: 3, cycle_anchor: "2026-11-30" });
  const dates = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-05"].flatMap((m) => occurrencesIn([b], none, m, "2026-11-01").map((o) => o.date));
  assert.deepEqual(dates, ["2026-11-30", "2027-02-28", "2027-05-31"]);
  const half = bill({ start_month: "2026-09-01", cycle_unit: "month", cycle_count: 6 });
  assert.equal(nextOccurrence(half, indexPayments([pay("2026-09-01")]), "2026-10-01")?.date, "2027-03-10");
});

test("siklus mingguan: bisa dua kali sebulan, periodenya tanggal tagihannya", () => {
  const b = bill({ start_month: "2026-12-01", due_day: 18, cycle_unit: "week", cycle_count: 2, cycle_anchor: "2026-12-18" });
  assert.deepEqual(occurrencesIn([b], none, "2027-01", "2026-12-01").map((o) => o.period), ["2027-01-01", "2027-01-15", "2027-01-29"]);
  assert.equal(occurrencesIn([b], none, "2026-11", "2026-12-01").length, 0);
  const paid = indexPayments([pay("2026-12-18"), pay("2027-01-01")]);
  assert.equal(nextOccurrence(b, paid, "2027-01-02")?.date, "2027-01-15");
  assert.deepEqual(openOccurrences(b, none, "2027-01-02").map((o) => [o.date, o.status]), [["2026-12-18", "overdue"], ["2027-01-01", "overdue"], ["2027-01-15", "upcoming"]]);
});

test("siklus panjang tetap punya jadwal berikutnya", () => {
  const b = bill({ start_month: "2026-01-01", cycle_unit: "month", cycle_count: 36 });
  assert.equal(nextOccurrence(b, indexPayments([pay("2026-01-01")]), "2026-02-01")?.date, "2029-01-10");
  const w = bill({ start_month: "2026-01-01", cycle_unit: "week", cycle_count: 60, cycle_anchor: "2026-01-10" });
  assert.equal(nextOccurrence(w, indexPayments([pay("2026-01-10")]), "2026-02-01")?.date, "2027-03-06");
});

test("biaya dan sebutan siklus", () => {
  const c = (cycle_unit: "week" | "month", cycle_count: number) => ({ amount: 120_000, frequency: "monthly" as const, cycle_unit, cycle_count });
  assert.deepEqual([c("week", 2), c("month", 1), c("month", 3), c("month", 12), c("month", 24)].map(monthlyCost), [260_000, 120_000, 40_000, 10_000, 5_000]);
  assert.deepEqual([c("week", 1), c("week", 2), c("month", 1), c("month", 3), c("month", 12), c("month", 24)].map((x) => cycleLabel(cycleOf(x))), ["minggu", "2 minggu", "bulan", "3 bulan", "tahun", "2 tahun"]);
  assert.deepEqual(previewDates("2027-01-31", { unit: "month", count: 1 }), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.deepEqual(previewDates("2027-01-02", { unit: "week", count: 2 }), ["2027-01-02", "2027-01-16", "2027-01-30"]);
});

test("siklus diubah: pembayaran lama tetap tampil", () => {
  const b = bill({ start_month: "2027-01-01", cycle_unit: "month", cycle_count: 12 });
  assert.equal(occurrencesIn([b], indexPayments([pay("2026-08-01")]), "2026-08", "2026-12-01")[0].status, "paid");
});

test("daftar perlu dibayar: satu baris per langganan, yang dibayar hari ini bisa dibatalkan", () => {
  const b = bill({ start_month: "2026-12-01" });
  assert.deepEqual(payRows([b], none, "2027-01-08").map((r) => [r.period, r.sub, r.late]), [["2026-12-01", "Terlambat 29 hari", true]]);
  const today = { ...pay("2027-01-01"), paid_on: "2027-01-08" };
  const rows = payRows([b], indexPayments([pay("2026-12-01"), today]), "2027-01-08");
  assert.deepEqual(rows.map((r) => [r.period, r.paymentId]), [["2027-01-01", "2027-01-01"]]);
  assert.equal(payRows([b], indexPayments([pay("2026-12-01"), today]), "2027-01-09")[0].period, "2027-02-01");
});
