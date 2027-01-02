import assert from "node:assert/strict";
import { test } from "node:test";
import { feeCategoryId, limitGap, limitReasons, looksTooBigForFee, shiftedOpening } from "../src/lib/limit";

test("selisih limit: denda membuat utang di bank lebih besar", () => {
  assert.equal(limitGap({ limit: 10_000_000, remaining: 6_850_000, balance: -3_000_000 }), 150_000);
  assert.equal(limitGap({ limit: 10_000_000, remaining: 7_500_000, balance: -3_000_000 }), -500_000);
  assert.equal(limitGap({ limit: 10_000_000, remaining: 7_000_000, balance: -3_000_000 }), 0);
  // Lebih bayar: sisa limit di atas limit kartu
  assert.equal(limitGap({ limit: 10_000_000, remaining: 10_200_000, balance: 0 }), -200_000);
});

test("sisa 0 di bank tidak menghapus kelebihan pemakaian yang sudah tercatat", () => {
  assert.equal(limitGap({ limit: 5_000_000, remaining: 0, balance: -5_300_000 }), 0);
  assert.equal(limitGap({ limit: 5_000_000, remaining: 0, balance: -4_900_000 }), 100_000);
});

test("pilihan penyebab ikut arah selisih, dan saldo awal tidak pernah di atas 0", () => {
  assert.deepEqual(limitReasons(100, 0, true), ["fee", "spend", "same"]);
  assert.deepEqual(limitReasons(100, 0, false), ["fee", "spend"]);
  assert.deepEqual(limitReasons(-100, -50, true), ["pay", "refund"]);
  assert.deepEqual(limitReasons(-100, -100, true), ["pay", "refund", "same"]);
  assert.deepEqual(limitReasons(0, 0, true), []);
  assert.equal(shiftedOpening(-100, 50), -150);
  assert.equal(shiftedOpening(-100, -150), null);
});

test("selisih besar ditandai, kategori bunga ditemukan walau namanya diubah", () => {
  assert.equal(looksTooBigForFee(150_000, 3_000_000), false);
  assert.equal(looksTooBigForFee(900_000, 3_000_000), true);
  assert.equal(feeCategoryId([{ id: "a", name: "Belanja", kind: "expense" }, { id: "b", name: "Denda kartu", kind: "expense" }]), "b");
  assert.equal(feeCategoryId([{ id: "a", name: "Bunga Deposito", kind: "income" }]), null);
});
