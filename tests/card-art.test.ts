import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { CARD_ART, PLAIN, artUrl, cardArt, type CardArtKey } from "../src/lib/card-art";
import { CARD_THEMES } from "../src/lib/brands";

test("setiap gambar kartu punya berkas, dan kuncinya sah untuk card_theme", () => {
  for (const k of Object.keys(CARD_ART) as CardArtKey[]) {
    assert.match(k, /^[a-z]{1,20}$/);
    assert.ok(!(k in CARD_THEMES) && (k as string) !== PLAIN, k);
    for (const small of [false, true]) assert.ok(existsSync(`public${artUrl(k, small)}`), k);
  }
});

test("pilihan sendiri menang, warna polos tetap polos, sisanya mendapat gambar tetap", () => {
  assert.equal(cardArt("emas", "bca", "x"), "emas");
  assert.equal(cardArt("navy", "bca", "x"), null);
  assert.equal(cardArt(PLAIN, "bca", "x"), null);
  assert.equal(cardArt(null, "bca", "x"), "fuji");
  assert.equal(cardArt(null, null, "Simobi"), cardArt("", null, "Simobi"));
  assert.ok(cardArt(null, "constructor", "x"));
});
