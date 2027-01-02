import assert from "node:assert/strict";
import { test } from "node:test";
import { readSpoken, wordsToNumbers } from "../src/lib/suara/parse";
import type { NamedAccount } from "../src/lib/whatsapp/parse";

const cat = (name: string, kind: "income" | "expense" = "expense") => ({ id: name, kind, name });
const categories = [cat("Gaji", "income"), cat("Bonus", "income"), cat("Belanja Dapur"), cat("Makan di Luar"), cat("Bensin"), cat("Parkir"), cat("Listrik"), cat("Internet")];
const acc = (id: string, name: string, kind: NamedAccount["kind"] = "bank"): NamedAccount => ({ id, name, kind, owner_user_id: null });
const accounts = [acc("bca", "BCA Ayah"), acc("tunai", "Dompet", "cash"), acc("gopay", "GoPay", "e_wallet")];
const ctx = { today: "2027-01-02", categories, accounts };
const read = (s: string) => readSpoken(s, ctx);
const brief = (s: string) => read(s).map((e) => [e.type, e.amount, e.description, e.category_id, e.account_id]);

test("angka yang diucapkan dengan kata", () => {
  const cases: [string, string][] = [
    ["lima puluh ribu", "50000"], ["tiga ratus ribu", "300000"], ["seratus dua puluh lima ribu", "125000"], ["dua juta lima ratus ribu", "2500000"],
    ["2 juta 500 ribu", "2500000"], ["sejuta dua ratus ribu", "1200000"], ["satu setengah juta", "1500000"], ["setengah juta", "500000"], ["tiga setengah juta", "3500000"],
    ["dua lima ribu", "25000"], ["sebelas ribu", "11000"], ["tujuh belas ribu lima ratus", "17500"], ["seribu", "1000"], ["sepuluh ribu", "10000"], ["goceng", "5000"],
    ["1,5 juta", "1500000"], ["delapan juta", "8000000"], ["dua ribu lima ratus", "2500"],
    ["dua kopi lima puluh ribu", "dua kopi 50000"], ["bensin 50 ribu 30 ribu", "bensin 50000 30000"], ["tanggal dua puluh delapan", "tanggal 28"], ["tiga desember", "3 desember"],
    ["Rp50.000", "Rp50.000"], ["300rb", "300rb"],
  ];
  for (const [s, n] of cases) assert.equal(wordsToNumbers(s), n, s);
});

test("satu ucapan", () => {
  assert.deepEqual(brief("Tadi saya beli bensin lima puluh ribu pakai BCA."), [["expense", 50000, "Bensin", "Bensin", "bca"]]);
  assert.deepEqual(brief("Bayar listrik Rp350.000 pakai GoPay"), [["expense", 350000, "Listrik", "Listrik", "gopay"]]);
  assert.deepEqual(brief("terima gaji delapan juta rupiah"), [["income", 8000000, "Gaji", "Gaji", null]]);
  assert.deepEqual(brief("catat pengeluaran makan siang 45.000 tunai"), [["expense", 45000, "Makan siang", "Makan di Luar", "tunai"]]);
  assert.deepEqual(brief("50 ribu buat bensin"), [["expense", 50000, "Bensin", "Bensin", null]]);
  assert.deepEqual(brief("Parkir Rp. 5.000"), [["expense", 5000, "Parkir", "Parkir", null]]);
});

test("beberapa transaksi dalam satu ucapan", () => {
  const amounts = (s: string) => read(s).map((e) => [e.amount, e.category_id, e.account_id]);
  const two = [[50000, "Bensin", "bca"], [30000, "Makan di Luar", null]];
  assert.deepEqual(amounts("bensin 50 ribu pakai BCA terus makan siang 30 ribu"), two);
  assert.deepEqual(amounts("Bensin 50 ribu pakai BCA, makan siang 30 ribu."), two);
  assert.deepEqual(amounts("bensin lima puluh ribu pakai bca makan siang tiga puluh ribu"), two); // tanpa jeda
  assert.deepEqual(amounts("Bensin 50.000, pakai BCA. Makan siang 30.000."), two);
  assert.deepEqual(amounts("50 ribu buat bensin 30 ribu buat makan"), [[50000, "Bensin", null], [30000, "Makan di Luar", null]]);
  assert.deepEqual(brief("beli nasi dan ayam 50 ribu"), [["expense", 50000, "Nasi dan ayam", null, null]]);
  assert.deepEqual(read("gaji 8 juta dan bonus 2 juta").map((e) => e.type), ["income", "income"]);
});

test("tanggal", () => {
  const dates = (s: string) => read(s).map((e) => e.occurred_on);
  assert.deepEqual(dates("kemarin beli bensin 50 ribu dan makan 30 ribu"), ["2027-01-01", "2027-01-01"]);
  assert.deepEqual(dates("beli bensin 50 ribu kemarin dan makan 30 ribu"), ["2027-01-01", "2027-01-02"]);
  assert.deepEqual(dates("parkir lima ribu tanggal dua puluh delapan desember"), ["2026-12-28"]);
});

test("yang meragukan ditandai, tidak ditebak", () => {
  const issues = (s: string) => read(s).map((e) => [e.amount, e.issues]);
  assert.deepEqual(issues("beli bensin"), [[null, ["no_amount"]]]);
  assert.deepEqual(issues("bensin 50 ribu eh 60 ribu"), [[null, ["many_amounts"]]]);
  assert.deepEqual(read("bensin 50 ribu eh 60 ribu")[0].amounts, [50000, 60000]);
  assert.deepEqual(issues("bensin 50 ribu pakai mandiri"), [[50000, ["no_account"]]]);
  assert.equal(read("kado 120 ribu pakai mandiri")[0].description, "Kado");
  assert.equal(read("makan siang 30 ribu eh 35 ribu")[0].description, "Makan siang");
  assert.deepEqual(issues("top up gopay 100 ribu"), [[100000, ["transfer"]]]);
  assert.deepEqual(issues("bensin dua juta lima ratus"), [[null, ["many_amounts"]]]);
  assert.deepEqual(read("bensin dua juta lima ratus")[0].amounts, [2500000, 2000500]);
  assert.deepEqual(issues("Beli bensin. Makan 50 ribu"), [[null, ["no_amount"]], [50000, []]]);
  assert.deepEqual(read(""), []);
});
