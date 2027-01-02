import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import { test } from "node:test";
import { PHOTO_THEME, brandTint, BUILTIN_BRANDS, CARD_NETWORKS, CARD_THEMES, guessBrand, mergeBrands, searchBrands } from "../src/lib/brands";

const dir = new URL("../public/logos/", import.meta.url).pathname;

test("setiap logo terdaftar punya file, dan sebaliknya", () => {
  const listed = new Set([...BUILTIN_BRANDS.filter((b) => b.logo).map((b) => `${b.slug}.svg`), ...Object.keys(CARD_NETWORKS).map((n) => `${n}.svg`)]);
  for (const f of listed) assert.ok(existsSync(dir + f), f);
  assert.deepEqual(readdirSync(dir).filter((f) => !listed.has(f)), []);
  assert.equal(new Set(BUILTIN_BRANDS.map((b) => b.slug)).size, BUILTIN_BRANDS.length);
});

test("logo cukup ringan untuk ponsel", () => {
  for (const f of readdirSync(dir)) assert.ok(statSync(dir + f).size < 40_000, f);
});

test("teks kartu terbaca di kedua ujung gradasi (WCAG AA)", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const b of BUILTIN_BRANDS.filter((x) => x.kind === "app")) assert.ok(1.05 / (lum(brandTint(b, b.name)) + 0.05) >= 4.7, `${b.slug} ${brandTint(b, b.name)}`);
  for (const [name, th] of [...BUILTIN_BRANDS.filter((b) => b.theme).map((b) => [b.slug, b.theme!] as const), ...Object.entries(CARD_THEMES)]) {
    for (const bg of [th.from, th.to]) {
      const [hi, lo] = [lum(bg), lum(th.ink === "light" ? "#ffffff" : "#1d1503")].sort((a, b) => b - a);
      assert.ok((hi + 0.05) / (lo + 0.05) >= 5, `${name} ${bg}: ${((hi + 0.05) / (lo + 0.05)).toFixed(2)}`);
    }
  }
});

test("foto sendiri tidak bentrok dengan warna", () => { for (const k of Object.keys(CARD_THEMES)) assert.match(k, /^[a-z]{1,20}$/); assert.ok(!(PHOTO_THEME in CARD_THEMES)); });

test("pencarian", () => {
  const first = (q: string) => searchBrands(BUILTIN_BRANDS, q).map((b) => b.slug);
  assert.deepEqual(first("shopee pay"), ["shopeepay"]);
  assert.ok(first("bank central").includes("bca"));
  assert.ok(first("photoshop").includes("adobe-cc"));
  assert.deepEqual(first("zzz"), []);
});

test("tebak bank dari nama akun", () => {
  const g = (n: string) => guessBrand(BUILTIN_BRANDS, n, ["bank", "wallet"])?.slug;
  assert.equal(g("BCA Ayah"), "bca");
  assert.equal(g("Tabungan BCA Syariah"), "bca-syariah");
  assert.equal(g("Dompet"), undefined);
});

test("logo keluarga menimpa bawaan tanpa mengubah komponen", () => {
  const merged = mergeBrands([{ id: "1", slug: "iqiyi", name: "iQIYI VIP", kind: "app", logo: "data:image/png;base64,AA==" }, { id: "2", slug: "koperasi", name: "Koperasi", kind: "bank", logo: null }]);
  assert.equal(merged.filter((b) => b.slug === "iqiyi").length, 1);
  assert.equal(merged.find((b) => b.slug === "iqiyi")?.logo, "data:image/png;base64,AA==");
  assert.equal(merged[0].slug, "koperasi");
});
