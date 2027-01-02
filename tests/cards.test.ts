import assert from "node:assert/strict";
import { test } from "node:test";
import { openCard, readTicket, sealCard, signTicket } from "../src/lib/card-crypto";

test("nomor kartu hanya terbuka dengan rahasia dan kartu yang sama", () => {
  const card = { number: "4111111111111111", expiry: "08/29", cvv: "321" };
  const sealed = sealCard("rahasia-a", "akun-1", card);
  assert.ok(!sealed.includes("4111") && sealed.length < 400);
  assert.notEqual(sealed, sealCard("rahasia-a", "akun-1", card));
  assert.deepEqual(openCard("rahasia-a", "akun-1", sealed), card);
  assert.deepEqual(openCard("rahasia-a", "akun-1", sealCard("rahasia-a", "akun-1", { number: "4111", expiry: null })), { number: "4111", expiry: null, cvv: null });
  assert.equal(openCard("rahasia-b", "akun-1", sealed), null);
  assert.equal(openCard("rahasia-a", "akun-2", sealed), null);
  const [v, iv, body, tag] = sealed.split(".");
  assert.equal(openCard("rahasia-a", "akun-1", [v, iv, `${body[0] === "A" ? "B" : "A"}${body.slice(1)}`, tag].join(".")), null);
  assert.equal(openCard("rahasia-a", "akun-1", "v1.."), null);
});

test("tiket buka kunci: milik orang, kegunaan, dan waktunya diperiksa", () => {
  const raw = signTicket("r", { user: "u1", use: "buka", challenge: "c" }, 60, 1000);
  assert.equal(readTicket("r", raw, "u1", "buka", 2000)?.challenge, "c");
  assert.equal(readTicket("r", raw, "u2", "buka", 2000), null);
  assert.equal(readTicket("r", raw, "u1", "sandi", 2000), null);
  assert.equal(readTicket("r", raw, "u1", "buka", 62_000), null);
  assert.equal(readTicket("x", raw, "u1", "buka", 2000), null);
  assert.equal(readTicket("r", raw.slice(0, -2), "u1", "buka", 2000), null);
  assert.equal(readTicket("r", undefined, "u1", "buka"), null);
});
