// Pembaca notifikasi bank & e-wallet: "Pembayaran QRIS Rp28.000 ke Kopi Kenangan berhasil" -> transaksi.
// Murni aturan, tanpa AI. Yang tidak yakin ditandai supaya ditanyakan, bukan ditebak.
import { matchCategory, type NamedCategory } from "../whatsapp/parse";
import type { AccountKind } from "../types";

export interface Notification { app: string; title: string; body: string }
export interface NotifAccount { id: string; name: string; kind: AccountKind; owner_user_id: string | null }

export type Reading =
  | { ok: false; why: "secret" | "not_done" | "promo" | "no_amount" }
  | { ok: true; type: "income" | "expense"; amount: number; description: string; reason: "transfer" | "amount" | null; card: boolean };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const has = (text: string, phrase: string) => !!phrase && ` ${text} `.includes(` ${phrase} `);

// ------------------------------------------------------------------ Nominal
const UNIT: Record<string, number> = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6 };
const AMOUNT_RE = /(?<![a-z])(?:rp\.?|idr)\s*(\d[\d.,]*)(?:\s*(ribu|rb|juta|jt|k)\b)?/gi;
// Nominal setelah kata ini bukan nilai transaksinya.
const SIDE_RE = /\b(saldo|sisa|limit|biaya|admin|fee|cashback|diskon|potongan|voucher|promo|minimal|minimum|min|hemat|hingga|bonus|poin|koin|coins?)\b[^.;\n]{0,24}$/i;
const SALDO_MOVES_RE = /\bsaldo\b[^.;\n]*\b(berkurang|bertambah|terpotong|dipotong|masuk|didebet|didebit|dikreditkan)\b[^.;\n]*$/i;

function toRupiah(raw: string, unit?: string): number | null {
  const s = raw.replace(/[.,]+$/, "");
  if (unit) return Math.round(Number(s.replace(",", ".")) * UNIT[unit.toLowerCase()]) || null;
  const whole = s.replace(/[.,]\d{1,2}$/, ""); // sen: 28.000,00 atau 28,000.00
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(whole)) return null;
  return Number(whole.replace(/[.,]/g, "")) || null;
}

function amounts(text: string): { value: number; total: boolean }[] {
  const out: { value: number; total: boolean }[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const value = toRupiah(m[1], m[2]);
    const before = text.slice(Math.max(0, m.index - 60), m.index);
    if (!value || value > 999_999_999_999) continue;
    if (SIDE_RE.test(before) && !SALDO_MOVES_RE.test(before)) continue;
    if (!out.some((a) => a.value === value)) out.push({ value, total: /\btotal\b[^.;\n]{0,24}$/i.test(before) });
  }
  return out;
}

// ------------------------------------------------------------------ Jenis notifikasi
const WARNING_RE = /\b(jangan|waspada|hati-hati)\b[^.!\n]*/gi; // "Jangan bagikan OTP" di akhir notifikasi transaksi
const SECRET_RE = /\b(otp|kode (verifikasi|rahasia|keamanan|akses)|verification code|passcode)\b/i;
const REFUND_RE = /\b(refund|pengembalian dana|(dana|uang|saldo)\b(?:[^.\n]|\.(?=\d))*\bdikembalikan)\b/i;
const NOT_DONE_RE = /\b(gagal|ditolak|dibatalkan|kedaluwarsa|kadaluarsa|expired|failed|declined|belum (dibayar|berhasil|selesai)|(menunggu|selesaikan|segera|lakukan) (pembayaran|bayar)|jatuh tempo|akan (didebet|didebit|dipotong|jatuh|dibayar)|meminta|minta uang|permintaan|sedang diproses)\b/i;
// Titik di dalam nominal (Rp28.000) bukan akhir kalimat, jadi boleh dilewati.
const IN_RE = /\b(menerima|terima (uang|transfer|dana)|(dana|uang|transfer|saldo) masuk|transaksi kredit|bertambah|dikreditkan|credited|received|(mengirim|mentransfer|transfer)\b(?:[^.\n]|\.(?=\d))*\b(kepadamu|ke ?kamu|ke anda|kepada anda)|(transfer|dana|uang|kiriman)\b(?:[^.\n]|\.(?=\d))*\b(diterima|masuk)|(diterima|masuk)\b(?:[^.\n]|\.(?=\d))*\bdari|gaji|payroll)\b/i;
const OUT_RE = /\b(pembayaran|bayar|dibayar|membayar|terbayar|transaksi|pembelian|belanja|debit|debet|didebet|didebit|db|berkurang|terpotong|dipotong|transfer|kirim|mengirim|terkirim|pengiriman|paid|payment|purchase|spent|qris|tarik tunai|penarikan|top ?up|isi (ulang|saldo)|setor tunai)\b/i;
const DONE_RE = /\b(berhasil|sukses|selesai|successful(ly)?|success|completed|diterima|menerima|terkirim|berkurang|bertambah|terpotong|didebet|didebit|dikreditkan|dibayar|(telah|sudah) (di|me|ber|ter)\w+)\b/i;
const PROMO_RE = /\b(diskon|promo|voucher|gratis|hingga|s\/d|mulai dari|yuk|ayo|klaim|buruan|menangkan|undian|nikmati|dapatkan|ajukan|pakai|gunakan|cashback)\b|%/i;
// Pindah uang antar akun sendiri atau bayar tagihan kartu: bukan pengeluaran, jadi selalu ditanyakan.
const MOVE_RE = /\b(top ?up|isi (ulang )?saldo|tarik tunai|penarikan (tunai|atm)|setor tunai|pindah (dana|saldo|buku)|pemindahbukuan|(pembayaran|bayar) (tagihan )?(kartu kredit|credit card|paylater))\b/i;
const NOT_MOVE_RE = /\b(pulsa|paket data|kuota|token|diamond|game|voucher)\b/i;

// ------------------------------------------------------------------ Nama toko / pengirim
const END = String.raw`(?=\s+(?:berhasil|sukses|selesai|pada|tgl|tanggal|dengan|sebesar|senilai|sejumlah|telah|sudah|via|melalui|menggunakan|pakai|dari|ke|rp|idr|has|was|on|is)\b|\s+rp\.?\s*\d|\s+idr\s*\d|\s*[;!\n(|]|[.,](?:\s|$)|\s+\d{1,2}[/:.-]\d{1,2}|\s*$)`;
const OUT_NAME = new RegExp(String.raw`\b(?:ke|di|kepada|merchant|at|to)\s+(?!rekening\b|akun\b|saldo\b|kamu\b|anda\b|bank\b|no\b)(\S.*?)${END}`, "gi");
const IN_NAME = new RegExp(String.raw`\b(?:dari|from)\s+(?!rekening\b|akun\b|saldo\b|bank\b|no\b)(\S.*?)${END}`, "gi");

function counterpart(text: string, type: "income" | "expense"): string | null {
  for (const m of text.matchAll(type === "income" ? IN_NAME : OUT_NAME)) {
    const name = m[1].replace(/[\s"'*:,-]+$/g, "").replace(/^["'*]+/, "").trim();
    if (/[a-z]{2}/i.test(name)) return name.slice(0, 80);
  }
  return null;
}

/** Baca satu notifikasi. `own` = nama akun & anggota keluarga: transfer ke/dari nama ini mungkin pindah dana sendiri. */
export function readNotification(n: Notification, own: string[] = []): Reading {
  const text = `${n.title}\n${n.body}`.replace(/[^\S\n]+/g, " ").replace(WARNING_RE, " ");
  if (SECRET_RE.test(text)) return { ok: false, why: "secret" };
  const refund = REFUND_RE.test(text);
  if (!refund && NOT_DONE_RE.test(text)) return { ok: false, why: "not_done" };

  const card = /\b(kartu kredit|credit card)\b/i.test(text);
  const plain = text.replace(/\b(kartu kredit|kartu debit|credit card|debit card)\b/gi, "kartu");
  // "Pembayaran Anda telah diterima" dan "Transfer ke BUDI telah diterima" adalah uang keluar.
  const sent = /\b(pembayaran|payment)\b[^\n]*\b(diterima|received|kami terima)\b/i.test(plain)
    || (/\b(transfer|kiriman|pengiriman)\b[^\n]*\bke (?!rekening\b|saldo\b|akun\b|kamu\b|anda\b)\w/i.test(plain) && !/\bdari\b/i.test(plain));
  const received = !sent && IN_RE.test(plain);
  if (!refund && !received && !OUT_RE.test(plain)) return { ok: false, why: "promo" };
  if (PROMO_RE.test(plain) && !DONE_RE.test(plain)) return { ok: false, why: "promo" };

  const found = amounts(text);
  if (!found.length) return { ok: false, why: "no_amount" };
  const total = found.find((a) => a.total);
  const type = refund || received ? "income" : "expense";
  const name = counterpart(text, type);

  const move = (MOVE_RE.test(text) && !NOT_MOVE_RE.test(text)) || (!!name && own.some((o) => norm(o).length >= 3 && has(norm(name), norm(o))));
  return {
    ok: true, type, amount: (total ?? found[0]).value, card: card && !move,
    description: name ?? (refund ? "Pengembalian dana" : n.title.trim().slice(0, 80) || (type === "income" ? "Uang masuk" : "Pembayaran")),
    reason: move ? "transfer" : found.length > 1 && !total ? "amount" : null,
  };
}

// ------------------------------------------------------------------ Kategori
const MERCHANTS: Record<string, string[]> = {
  "Belanja Dapur": ["indomaret", "alfamart", "alfamidi", "superindo", "super indo", "hypermart", "transmart", "lotte mart", "lottemart", "ranch market", "foodhall", "hero", "farmers market", "sayurbox", "segari", "astro"],
  "Makan di Luar": ["starbucks", "fore", "janji jiwa", "tomoro", "mcdonald", "mcdonalds", "mcd", "kfc", "burger king", "pizza hut", "dominos", "hokben", "solaria", "mixue", "chatime", "richeese", "yoshinoya", "bakery", "cafe", "coffee", "rm", "warung", "kedai"],
  "Belanja": ["tokopedia", "shopee", "lazada", "blibli", "bukalapak", "tiktok shop", "uniqlo", "miniso", "ikea", "ace hardware", "azko"],
  "Bensin": ["pertamina", "mypertamina", "bp akr", "vivo energy"],
  "Internet": ["telkomsel", "xl", "indosat", "smartfren", "biznet", "first media", "myrepublic", "by u"],
  "Hiburan": ["cgv", "cinema xxi", "xxi", "tix id", "steam", "youtube", "disney", "vidio"],
  "Liburan / Wisata": ["traveloka", "tiket com", "agoda", "booking com", "airbnb", "kai access"],
};

export function guessCategory(description: string, type: "income" | "expense", categories: NamedCategory[]): string | null {
  const usable = categories.filter((c) => c.kind === type);
  const direct = matchCategory(description, usable);
  if (direct) return direct.id;
  const t = norm(description);
  const name = Object.entries(MERCHANTS).find(([, words]) => words.some((w) => has(t, w)))?.[0];
  return usable.find((c) => c.name === name)?.id ?? null;
}

// ------------------------------------------------------------------ Akun
const ALIAS: [RegExp, string][] = [
  [/flazz/, "flazz"], [/\be ?money\b/, "emoney"], // sebelum bank: "Flazz BCA" bukan rekening BCA
  [/\bbca\b|mybca/, "bca"], [/livin|mandiri/, "mandiri"], [/brimo|qita|\bbri\b/, "bri"], [/wondr|\bbni\b/, "bni"], [/seabank/, "seabank"], [/simobi|sinar ?mas/, "sinarmas"],
  [/gopay|gojek/, "gopay"], [/shopee/, "shopeepay"], [/\bovo\b/, "ovo"], [/\bdana\b/, "dana"], [/linkaja/, "linkaja"], [/\bbsi\b|byond/, "bsi"],
  [/jago/, "jago"], [/jenius|\bbtpn\b|smbc/, "jenius"], [/cimb|octo/, "cimb"], [/permata/, "permata"], [/\bbtn\b|\bbale\b/, "btn"], [/\bblu\b/, "blu"], [/neobank|\bneo\b/, "neo"],
];

// Sebagian versi iOS atau otomatisasi lain mengirim Bundle Identifier ("id.dana.app"), bukan nama aplikasi.
// Aplikasi berbeda dari merek yang sama tetap dipisah (Gojek dan GoPay), supaya satu transaksi yang diberitahukan keduanya ketahuan dobel.
const BUNDLES: [RegExp, string][] = [
  [/mybca/, "myBCA"], [/bca/, "BCA mobile"], [/simobi|sinarmas/, "SimobiPlus"], [/wondr/, "wondr by BNI"], [/bni/, "BNI"], [/gopay/, "GoPay"], [/go-?jek/, "Gojek"],
  [/shopeepay/, "ShopeePay"], [/shopee/, "Shopee"], [/\bovo\b/, "OVO"], [/\bdana\b/, "DANA"], [/alipay/, "Alipay"], [/allo/, "Allo Bank"],
  [/mobilesms/, "Messages"], [/mobilemail|gmail/, "Mail"],
];
const appName = (app: string) => (/^[a-z][\w-]*(\.[\w-]+)+$/i.test(app) ? BUNDLES.find(([re]) => re.test(app.toLowerCase()))?.[1] ?? app : app);

/** Nama sumber yang diingat per anggota. SMS dan email memakai nama pengirimnya; kartu kredit dipisah dari rekening. */
export function sourceName(n: Notification, card: boolean): string {
  const app = appName(n.app.trim());
  const viaMessages = /^(messages?|pesan|google messages|sms|mail|gmail|email)$/i.test(app);
  const base = ((viaMessages ? n.title : app) || n.title || "Tidak diketahui").trim().slice(0, 60) || "Tidak diketahui";
  return card ? `${base} (kartu kredit)` : base;
}

const brandOf = (s: string) => ALIAS.find(([re]) => re.test(s))?.[1] ?? null;

/** Tebak akun dari nama aplikasi; null bila tidak ada atau lebih dari satu kemungkinan. */
export function guessAccount(source: string, card: boolean, accounts: NotifAccount[], userId: string): string | null {
  const s = norm(source);
  const brand = brandOf(s);
  const hits = accounts
    .filter((a) => (card ? a.kind === "credit_card" : a.kind !== "credit_card" && a.kind !== "loan" && a.kind !== "cash"))
    .filter((a) => brand !== "dana" || a.kind === "e_wallet") // "Dana Darurat" bukan dompet DANA
    .filter((a) => (brand ? brandOf(norm(a.name)) === brand : has(norm(a.name), s)));
  const mine = hits.filter((a) => a.owner_user_id === userId);
  const pool = mine.length ? mine : hits.filter((a) => !a.owner_user_id);
  return pool.length === 1 ? pool[0].id : null;
}
