import assert from "node:assert/strict";
import { test } from "node:test";
import { guessAccount, guessCategory, readNotification, sourceName, type NotifAccount } from "../src/lib/notifikasi/parse";

const own = ["BCA Ayah", "GoPay", "Dompet", "Auditya"];
const read = (body: string, title = "", app = "myBCA") => readNotification({ app, title, body }, own);
const txn = (body: string, title = "") => {
  const r = read(body, title);
  assert.ok(r.ok, `${title} | ${body}: ${JSON.stringify(r)}`);
  return r;
};
const why = (body: string, title = "") => { const r = read(body, title); return r.ok ? r : r.why; };

test("contoh dari video", () => {
  assert.deepEqual(txn("Pembayaran QRIS Rp28.000 ke Kopi Kenangan berhasil"), { ok: true, type: "expense", amount: 28000, description: "Kopi Kenangan", reason: null, card: false });
});

test("uang keluar", () => {
  const cases: [string, number, string][] = [
    ["Transaksi QRIS sebesar Rp 45.500,00 di INDOMARET KEMANG berhasil.", 45500, "INDOMARET KEMANG"],
    ["Transfer Rp500.000 ke BUDI SANTOSO berhasil pada 31/12/2026 19:02", 500000, "BUDI SANTOSO"],
    ["Transfer Rp500.000 ke BUDI telah diterima", 500000, "BUDI"],
    ["Transfer Rp500.000 dari BCA 1234567 ke BUDI berhasil", 500000, "BUDI"],
    ["Pembayaran tagihan Anda Rp350.000 ke INDIHOME telah kami terima", 350000, "INDIHOME"],
    ["You paid IDR 125,000.00 to Tokopedia", 125000, "Tokopedia"],
    ["Pembayaran ke PLN PREPAID sebesar Rp102.500 berhasil. Biaya admin Rp2.500. Saldo Rp1.234.567", 102500, "PLN PREPAID"],
    ["Saldo GoPay kamu berkurang Rp17.000 untuk bayar ke Warung Bu Siti.", 17000, "Warung Bu Siti"],
    ["Pembayaran Rp28.000 ke Fore Coffee berhasil. Jangan bagikan OTP kepada siapa pun.", 28000, "Fore Coffee"],
    ["Pembayaran Rp90.000 ke Solaria berhasil! Yuk klaim voucher Rp10.000", 90000, "Solaria"],
  ];
  for (const [s, amount, description] of cases) {
    const r = txn(s);
    assert.deepEqual([r.type, r.amount, r.description, r.reason], ["expense", amount, description, null], s);
  }
});

test("uang masuk", () => {
  const cases: [string, number, string][] = [
    ["Kamu menerima Rp50.000 dari ANI WIJAYA", 50000, "ANI WIJAYA"],
    ["Transfer masuk sebesar Rp1.500.000,00 dari PT MAJU JAYA", 1500000, "PT MAJU JAYA"],
    ["ANI mengirim Rp75.000 kepadamu", 75000, "Info"],
    ["Refund Rp30.000 dari Tokopedia telah masuk ke saldo", 30000, "Tokopedia"],
    ["Pesanan dibatalkan. Dana Rp30.000 telah dikembalikan", 30000, "Pengembalian dana"],
  ];
  for (const [s, amount, description] of cases) {
    const r = txn(s, "Info");
    assert.deepEqual([r.type, r.amount, r.description], ["income", amount, description], s);
  }
});

test("bukan transaksi: tidak disimpan", () => {
  assert.equal(why("Kode OTP 123456 untuk transaksi Rp250.000 di Tokopedia. Jangan berikan ke siapa pun"), "secret");
  assert.equal(why("JANGAN BERIKAN kode OTP 123456 untuk transaksi Rp250.000 di Tokopedia"), "promo");
  assert.equal(why("Pembayaran Rp28.000 ke Kopi Kenangan gagal"), "not_done");
  assert.equal(why("Tagihan Rp350.000 jatuh tempo besok"), "not_done");
  assert.equal(why("ANI meminta Rp50.000 dari kamu"), "not_done");
  assert.equal(why("Diskon hingga Rp50.000 bayar pakai QRIS di Kopi Kenangan"), "promo");
  assert.equal(why("Dapatkan cashback Rp25.000 untuk pembayaran listrik"), "promo");
  assert.equal(why("Login baru di perangkat lain"), "promo");
  assert.equal(why("Pembayaran berhasil"), "no_amount");
});

test("yang meragukan ditanyakan", () => {
  for (const s of ["Top up GoPay Rp100.000 berhasil", "Tarik tunai Rp300.000 di ATM BCA KEMANG berhasil", "Pembayaran kartu kredit Rp2.000.000 berhasil", "Transfer Rp200.000 ke GOPAY AUDITYA berhasil", "Transfer Rp200.000 dari Auditya diterima"]) {
    assert.equal(txn(s).reason, "transfer", s);
  }
  assert.equal(txn("Top up pulsa Rp50.000 ke Telkomsel berhasil").reason, null);
  assert.equal(txn("Pembayaran Rp20.000 dan Rp5.000 ke Parkir berhasil").reason, "amount");
  assert.equal(txn("Pembayaran Rp20.000 ongkir Rp5.000 total Rp25.000 ke Toko A berhasil").amount, 25000);
});

test("kartu kredit dipisah dari rekening", () => {
  const r = txn("Transaksi kartu kredit xx1234 sebesar Rp310.000 di UNIQLO pada 31/12");
  assert.deepEqual([r.type, r.card, r.description], ["expense", true, "UNIQLO"]);
  assert.equal(sourceName({ app: "myBCA", title: "", body: "" }, true), "myBCA (kartu kredit)");
  assert.equal(sourceName({ app: "Messages", title: "BANK BRI", body: "" }, false), "BANK BRI");
  // Bundle Identifier dari iPhone
  const from = (app: string, title = "") => sourceName({ app, title, body: "" }, false);
  assert.equal(from("com.bca.mybca.omni"), "myBCA");
  assert.equal(from("id.dana.app"), "DANA");
  assert.equal(from("com.go-jek.ios"), "Gojek");
  assert.equal(from("com.gojek.gopay"), "GoPay");
  assert.equal(from("com.apple.MobileSMS", "BANK BRI"), "BANK BRI");
  assert.equal(from("com.contoh.lain"), "com.contoh.lain");
});

test("akun dari nama aplikasi", () => {
  const acc = (id: string, name: string, kind: NotifAccount["kind"], owner: string | null = null): NotifAccount => ({ id, name, kind, owner_user_id: owner });
  const list = [acc("a", "BCA Ayah", "bank", "u1"), acc("b", "BCA Ibu", "bank", "u2"), acc("c", "Mandiri", "bank"), acc("k", "BCA Everyday", "credit_card"), acc("g", "GoPay", "e_wallet"), acc("s", "Shopee Pay", "e_wallet"),
    acc("m", "Bank Sinar Mas", "bank"), acc("n", "BNI", "bank"), acc("d", "DANA", "e_wallet"), acc("dd", "Dana Darurat", "savings")];
  assert.equal(guessAccount("myBCA", false, list, "u1"), "a");
  assert.equal(guessAccount("BCA mobile", false, list, "u2"), "b");
  assert.equal(guessAccount("BCA mobile", false, list, "u3"), null);
  assert.equal(guessAccount("Livin' by Mandiri", false, list, "u1"), "c");
  assert.equal(guessAccount("myBCA (kartu kredit)", true, list, "u1"), "k");
  assert.equal(guessAccount("Gojek", false, list, "u1"), "g");
  assert.equal(guessAccount("ShopeePay", false, list, "u1"), "s");
  assert.equal(guessAccount("SimobiPlus", false, list, "u1"), "m");
  assert.equal(guessAccount("wondr by BNI", false, list, "u1"), "n");
  assert.equal(guessAccount("DANA", false, list, "u1"), "d");
  assert.equal(guessAccount("OVO", false, list, "u1"), null);
});

test("kategori dari nama toko", () => {
  const cats = ["Belanja Dapur", "Makan di Luar", "Belanja"].map((name) => ({ id: name, name, kind: "expense" as const }));
  assert.equal(guessCategory("INDOMARET KEMANG", "expense", cats), "Belanja Dapur");
  assert.equal(guessCategory("Kopi Kenangan", "expense", cats), "Makan di Luar");
  assert.equal(guessCategory("BUDI SANTOSO", "expense", cats), null);
});
