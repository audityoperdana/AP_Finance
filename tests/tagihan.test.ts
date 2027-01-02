import assert from "node:assert/strict";
import { test } from "node:test";
import { debtAtClosing, matchRows, type AppRow } from "../src/lib/tagihan/match";
import { isFee, isPayment, maskLayout, readStatement, type Line } from "../src/lib/tagihan/parse";

/** Dua spasi atau lebih = sel baru, x = posisi huruf. */
const page = (s: string): Line[] => s.split("\n").filter((l) => l.trim()).map((l) => [...l.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ x: m.index, text: m[0] })));

const TABLE = page(`
NOMOR KARTU 4111-11XX-XXXX-4821        TANGGAL TAGIHAN        : 28 DESEMBER 2026
TANGGAL JATUH TEMPO   : 13 JANUARI 2027
TAGIHAN BULAN LALU     PEMBAYARAN      PEMBELANJAAN      TAGIHAN BARU      PEMBAYARAN MINIMUM
2.500.000              1.000.000       735.000           2.235.000         111.750
SALDO SEBELUMNYA                                   2.500.000
01-DEC  02-DEC  PEMBAYARAN - MYBCA                 1.000.000 CR
05-DEC  06-DEC  TOKOPEDIA JAKARTA ID                 500.000
        USD 10.00 KURS 16.300
28-DEC  28-DEC  BUNGA                                135.000
28-DEC  28-DEC  DENDA KETERLAMBATAN                  100.000
SUBTOTAL                                             735.000
`);

test("tabel ringkasan: kolom dibaca dari posisinya, totalnya pas", () => {
  const s = readStatement(TABLE, "2027-01-02");
  assert.equal(s.date, "2026-12-28");
  assert.deepEqual([s.previous, s.total, s.balanced], [2_500_000, 2_235_000, true]);
  assert.deepEqual(s.rows.map((r) => [r.date, r.description, r.amount, r.credit]), [
    ["2026-12-01", "PEMBAYARAN - MYBCA", 1_000_000, true], ["2026-12-05", "TOKOPEDIA JAKARTA ID", 500_000, false],
    ["2026-12-28", "BUNGA", 135_000, false], ["2026-12-28", "DENDA KETERLAMBATAN", 100_000, false],
  ]);
  assert.deepEqual(s.cards, ["4821"]);
});

test("format koma, tanpa tanda CR, dan tahun yang berganti", () => {
  const s = readStatement(page(`
Statement Date   15/01/2027
Previous Balance   1,200,000.00
28/12  29/12  PAYMENT THANK YOU        1,200,000.00
30/12  31/12  NETFLIX.COM                186,000.00
03/01  04/01  GRAB*A-7XK                  45,500.00
New Balance   231,500.00`), "2027-01-20");
  assert.equal(s.balanced, true);
  assert.equal(s.total, 231_500);
  assert.deepEqual(s.rows.map((r) => [r.date, r.credit]), [["2026-12-28", true], ["2026-12-30", false], ["2027-01-03", false]]);
});

test("baris yang hilang ketahuan karena totalnya tidak pas", () => {
  const s = readStatement(TABLE.filter((l) => !/TOKOPEDIA/.test(l.map((c) => c.text).join())), "2027-01-02");
  assert.equal(s.balanced, false);
  assert.equal(s.total, 2_235_000);
});

test("beberapa kartu dalam satu tagihan dipisah", () => {
  const s = readStatement(page(`
Tanggal Cetak   20 Des 2026
Tagihan sebelumnya   Rp 0,00
Total tagihan   Rp 300.000,00
4111 11XX XXXX 1111   AYAH
01 Des 2026   02 Des 2026   INDOMARET   Rp 100.000,00
4111 11XX XXXX 2222   IBU
03 Des 2026   04 Des 2026   ALFAMART   Rp 200.000,00`), "2027-01-02");
  assert.deepEqual(s.rows.map((r) => r.card), ["1111", "2222"]);
  assert.equal(s.balanced, true);
});

test("istilah Bank Mega dan dua tanggal yang berdempetan", () => {
  const s = readStatement(page(`
Tanggal Cetak   21 DEC 2026
Saldo Akhir   1.150.000   Pembayaran Minimal   57.500
Jumlah Tagihan Sebelumnya   1.000.000
02 DEC 2026 03 DEC 2026 SUPERINDO DEPOK 100.000
04 DEC 06 DEC HOKBEN 50.000`), "2027-01-02");
  assert.deepEqual([s.previous, s.total, s.balanced], [1_000_000, 1_150_000, true]);
  assert.deepEqual(s.rows.map((r) => [r.date, r.description]), [["2026-12-02", "SUPERINDO DEPOK"], ["2026-12-04", "HOKBEN"]]);
});

const app = (id: string, date: string, amount: number, credit = false, description = ""): AppRow => ({ id, date, amount, credit, description, category_id: null });

test("pencocokan: tanggal terdekat menang, satu catatan satu baris, sisanya jadi daftar selisih", () => {
  const s = readStatement(TABLE, "2027-01-02");
  const rows = [app("bayar", "2026-12-01", 1_000_000, true), app("toko-jauh", "2026-12-09", 500_000), app("toko", "2026-12-05", 500_000), app("nanti", "2026-12-30", 75_000), app("lama", "2026-11-20", 10_000)];
  const m = matchRows(s.rows, rows, s.date!);
  assert.deepEqual(m.pairs.map((p) => p.app.id), ["bayar", "toko"]);
  assert.deepEqual(m.missing.map((r) => r.description), ["BUNGA", "DENDA KETERLAMBATAN"]);
  assert.deepEqual(m.extra.map((a) => a.id), ["toko-jauh"]);
  assert.deepEqual(m.later.map((a) => a.id), ["nanti"]);
  // Saldo awal -2.490.000, lalu semua catatan di atas
  const balance = -2_490_000 - 10_000 + 1_000_000 - 500_000 - 500_000 - 75_000;
  assert.equal(debtAtClosing(balance, m), 2_000_000);
  assert.equal(debtAtClosing(balance, m) + 235_000, s.total); // setelah bunga dan denda dicatat: sama dengan bank
});

test("pembayaran tidak pernah dipasangkan dengan belanja bernominal sama", () => {
  const s = readStatement(TABLE, "2027-01-02");
  assert.equal(matchRows(s.rows, [app("x", "2026-12-01", 1_000_000, false)], s.date!).pairs.length, 0);
});

test("jenis baris dan penyamaran", () => {
  assert.ok(isFee("BEA MATERAI") && isFee("LATE CHARGE") && !isFee("COFFEE BEAN"));
  assert.ok(isPayment("PEMBAYARAN - MYBCA") && !isPayment("TOKOPEDIA"));
  const masked = maskLayout(page("BUDI SANTOSO   4111-11XX-XXXX-4821   TAGIHAN BARU   2.235.000"));
  assert.ok(!/budi|4821|2\.235/i.test(masked) && /TAGIHAN BARU/.test(masked));
});
