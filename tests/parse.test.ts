import assert from "node:assert/strict";
import { test } from "node:test";
import { findAmounts, matchCategory, parseLine, type NamedAccount } from "../src/lib/whatsapp/parse";

const cat = (name: string, kind: "income" | "expense" = "expense") => ({ id: name, kind, name });
const categories = [
  cat("Gaji", "income"), cat("Bonus", "income"), cat("Pemasukan Lainnya", "income"),
  cat("Belanja Dapur"), cat("Air"), cat("Belanja"), cat("Makan di Luar"), cat("Bensin"), cat("Parkir"), cat("Uang Saku"),
  cat("ART / Asisten Rumah Tangga"), cat("Les / Bimbel"), cat("Kucing"),
];
const acc = (id: string, name: string, kind: NamedAccount["kind"] = "bank", owner_user_id: string | null = null): NamedAccount => ({ id, name, kind, owner_user_id });
const accounts = [acc("bca", "BCA Ayah"), acc("tunai", "Dompet", "cash"), acc("gopay", "GoPay", "e_wallet")];
const ctx = { today: "2026-12-30", categories, accounts };
const draft = (s: string) => {
  const r = parseLine(s, ctx);
  assert.ok(r.ok, `${s}: ${JSON.stringify(r)}`);
  return r.draft;
};
const reason = (s: string) => { const r = parseLine(s, ctx); return r.ok ? r.draft : r.reason; };

test("contoh utama", () => {
  assert.deepEqual(draft("bayar bensin 300rb"), { type: "expense", amount: 300000, occurred_on: "2026-12-30", description: "bensin", category_id: "Bensin", account_id: null });
});

test("ragam penulisan nominal", () => {
  const cases: [string, number][] = [
    ["300rb", 300000], ["300 ribu", 300000], ["300k", 300000], ["1,5jt", 1500000], ["1.5 juta", 1500000], ["Rp 25.000", 25000],
    ["rp25000", 25000], ["Rp1.250.000", 1250000], ["25.000,00", 25000], ["12,5rb", 12500], ["2M", 2e9],
  ];
  for (const [s, n] of cases) assert.deepEqual(findAmounts(`kopi ${s}`).map((a) => a.value), [n], s);
});

test("jumlah barang bukan nominal", () => {
  assert.equal(draft("beli 2 kopi 50rb").amount, 50000);
  assert.equal(reason("beli 2 kopi"), "no_amount");
  assert.equal(reason("halo"), "no_amount");
  assert.equal(reason("makan 50rb parkir 5rb"), "many_amounts");
});

test("tanggal", () => {
  assert.equal(draft("parkir 5rb kemarin").occurred_on, "2026-12-29");
  assert.equal(draft("parkir 5rb kemarin lusa").occurred_on, "2026-12-28");
  assert.equal(draft("parkir 5rb tgl 12").occurred_on, "2026-12-12");
  assert.equal(draft("parkir 5rb 28/12").occurred_on, "2026-12-28");
  assert.equal(draft("parkir 5rb 3 des").occurred_on, "2026-12-03");
  assert.equal(draft("parkir 5rb 3 desember 2026").occurred_on, "2026-12-03");
  assert.equal(reason("parkir 5rb 31/12/2026"), "bad_date");
  const jan = parseLine("parkir 5rb 28/12", { ...ctx, today: "2027-01-02" });
  assert.ok(jan.ok && jan.draft.occurred_on === "2026-12-28");
});

test("pemasukan dan pengeluaran", () => {
  assert.deepEqual([draft("gaji 8jt").type, draft("gaji 8jt").category_id], ["income", "Gaji"]);
  assert.deepEqual([draft("bayar gaji art 1jt").type, draft("bayar gaji art 1jt").category_id], ["expense", "ART / Asisten Rumah Tangga"]);
  assert.equal(draft("terima uang dari ibu 500rb").type, "income");
});

test("kategori: frasa terpanjang, kata utuh, kategori buatan sendiri", () => {
  assert.equal(draft("uang jajan kakak 20rb").category_id, "Uang Saku");
  assert.equal(draft("belanja sayur 120rb").category_id, "Belanja Dapur");
  assert.equal(draft("belanja 120rb").category_id, "Belanja");
  assert.equal(draft("makanan kucing 80rb").category_id, "Kucing");
  assert.equal(draft("jasa cairan 80rb").category_id, null);
  assert.equal(matchCategory("entah apa", categories), null);
});

test("akun disebut di pesan", () => {
  assert.equal(draft("bensin 300rb pakai bca").account_id, "bca");
  assert.equal(draft("bensin 300rb bca ayah").account_id, "bca");
  assert.equal(draft("kopi ayah 20rb").account_id, null);
});

test("pindah uang tidak dicatat sebagai pengeluaran", () => {
  for (const s of ["top up gopay 100rb", "tarik tunai 500rb", "transfer 1jt ke gopay", "bayar kartu kredit 2jt"]) assert.equal(reason(s), "transfer", s);
  assert.equal(draft("transfer ibu 500rb").amount, 500000);
});

test("bank dan e-wallet dengan berbagai sebutan", () => {
  const all = [...accounts, acc("bca-cc", "BCA Everyday", "credit_card"), acc("sinarmas", "Simobi"), acc("dana", "DANA", "e_wallet"), acc("spay", "Shopee Pay", "e_wallet"), acc("mandiri", "Mandiri Ibu")];
  const account = (s: string) => { const r = parseLine(s, { ...ctx, accounts: all }); return r.ok ? r.draft.account_id : r.reason; };
  const cases: [string, string | null][] = [
    ["bensin 300rb pake bca", "bca"], ["bensin 300rb BCA", "bca"], ["bensin 300rb via qris bca", "bca"],
    ["bensin 300rb pakai kartu kredit bca", "bca-cc"], ["bensin 300rb pakai cc", "bca-cc"],
    ["bensin 300rb pakai sinarmas", "sinarmas"], ["kopi 20rb pakai dana", "dana"], ["kopi 20rb pakai shopeepay", "spay"],
    ["kopi 20rb mandiri", "mandiri"], ["kopi dana 20rb kemarin", "dana"], ["dana darurat 20rb", null], ["kopi 20rb tunai", "tunai"], ["kopi 20rb cash", "tunai"],
    ["kelas belajar mandiri anak 20rb", null], ["iuran dana sosial 20rb", null], ["kopi 20rb pakai diskon", null],
    ["transfer 500rb ke bni ibu dari gopay", "gopay"], ["transfer 500rb ke bca", "transfer"],
  ];
  for (const [s, want] of cases) assert.equal(account(s), want, s);
  assert.equal(draft("bensin 300rb pakai BCA").description, "bensin");
});

test("akun yang belum ada atau tidak jelas tidak dicatat ke akun bawaan", () => {
  assert.equal(reason("bensin 300rb pakai ovo"), "no_account");
  assert.equal(reason("bensin 300rb pakai kartu kredit bca"), "no_account");
  const two = [acc("a", "BCA Ayah", "bank", "u1"), acc("b", "BCA Ibu", "bank", "u2")];
  const run = (userId?: string) => { const r = parseLine("bensin 300rb pakai bca", { ...ctx, accounts: two, userId }); return r.ok ? r.draft.account_id : r.reason; };
  assert.deepEqual([run(), run("u1"), run("u2")], ["many_accounts", "a", "b"]);
});
