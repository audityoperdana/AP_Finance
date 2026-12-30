// Pembaca pesan WhatsApp: "bayar bensin 300rb" -> transaksi. Murni aturan, tanpa AI,
// jadi hasilnya selalu sama dan isi pesan tidak dikirim ke pihak ketiga.
import { MONTHS, MONTHS_SHORT } from "../format";

export interface NamedCategory { id: string; kind: "income" | "expense"; name: string }
export interface NamedAccount { id: string; name: string }

export interface Draft {
  type: "income" | "expense";
  amount: number;
  occurred_on: string;
  description: string;
  category_id: string | null;
  account_id: string | null;
}
export type LineResult = { ok: true; draft: Draft } | { ok: false; reason: "no_amount" | "many_amounts" | "transfer" | "bad_date"; text: string };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const hasPhrase = (text: string, phrase: string) => !!phrase && ` ${text} `.includes(` ${phrase} `);

// ------------------------------------------------------------------ Nominal
const UNIT: Record<string, number> = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6, m: 1e9, miliar: 1e9, milyar: 1e9 };
const AMOUNT_RE = /(?<![\w.,])(rp\.?\s*)?(\d+(?:[.,]\d+)*)(?:\s*(ribu|rb|k|juta|jt|miliar|milyar|m))?(?![\w]|[.,]\d)/gi;

function toNumber(raw: string, unit: number): number | null {
  if (unit === 1) {
    // Tanpa satuan: titik/koma hanya sah sebagai pemisah ribuan (25.000), kecuali desimal sen (25.000,00)
    const m = raw.match(/^(\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*|\d+)(?:[.,]\d{1,2})?$/);
    return m ? Number(m[1].replace(/[.,]/g, "")) : null;
  }
  if (/^\d{1,3}([.,]\d{3}){2,}$/.test(raw)) return null; // "1.000.000 rb" tidak masuk akal
  if (!/^\d+([.,]\d+)?$/.test(raw)) return null;
  return Math.round(Number(raw.replace(",", ".")) * unit);
}

/** Semua nominal di teks. Angka polos di bawah 500 ("2 kopi") dianggap jumlah barang, bukan rupiah. */
export function findAmounts(text: string): { value: number; match: string }[] {
  const strong: { value: number; match: string }[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const value = toNumber(m[2], m[3] ? UNIT[m[3].toLowerCase()] : 1);
    if (value === null || value <= 0) continue;
    if (m[1] || m[3] || value >= 500) strong.push({ value, match: m[0] });
  }
  return strong;
}

// ------------------------------------------------------------------ Tanggal
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

function makeDate(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
}

/** Mengembalikan tanggal dan teks tanpa kata tanggalnya; null bila tanggalnya tidak sah atau di masa depan. */
function takeDate(text: string, today: string): { date: string; rest: string } | null {
  const [ty, tm] = today.split("-").map(Number);
  const done = (date: string | null, match: string) => (date && date <= today ? { date, rest: text.replace(match, " ") } : null);

  let m = text.match(/\b(kemarin lusa|kemaren lusa|kemarin|kemaren|kmrn|hari ini|tadi (?:pagi|siang|sore|malam))\b/i);
  if (m) return done(shift(today, /lusa/i.test(m[1]) ? -2 : /^k/i.test(m[1]) ? -1 : 0), m[0]);

  m = text.match(/(?<!\d)(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?(?!\d)/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : ty;
    let date = makeDate(y, Number(m[2]), Number(m[1]));
    if (date && !m[3] && date > today) date = makeDate(y - 1, Number(m[2]), Number(m[1])); // "28/12" ditulis di Januari
    return done(date, m[0]);
  }
  const names = [...MONTHS, ...MONTHS_SHORT].map((n) => n.toLowerCase());
  m = text.match(new RegExp(`(?:\\b(?:tgl|tanggal)\\s*)?(?<!\\d)(\\d{1,2})\\s+(${names.join("|")})(?:\\s+(\\d{4}))?\\b`, "i"));
  if (m) {
    const month = (names.indexOf(m[2].toLowerCase()) % 12) + 1;
    let date = makeDate(m[3] ? Number(m[3]) : ty, month, Number(m[1]));
    if (date && !m[3] && date > today) date = makeDate(ty - 1, month, Number(m[1]));
    return done(date, m[0]);
  }
  m = text.match(/\b(?:tgl|tanggal)\s*(\d{1,2})(?!\d)/i);
  if (m) {
    let date = makeDate(ty, tm, Number(m[1]));
    if (!date || date > today) date = tm === 1 ? makeDate(ty - 1, 12, Number(m[1])) : makeDate(ty, tm - 1, Number(m[1]));
    return done(date, m[0]);
  }
  return { date: today, rest: text };
}

// ------------------------------------------------------------------ Kategori
// Kata kunci -> nama kategori bawaan. Kategori yang sudah diganti nama tetap dikenali dari namanya sendiri.
const KEYWORDS: Record<string, string[]> = {
  "Bensin": ["bensin", "bbm", "pertalite", "pertamax", "solar", "shell", "spbu"],
  "Parkir": ["parkir"],
  "Tol": ["tol", "etoll", "e toll"],
  "Servis Kendaraan": ["servis mobil", "servis motor", "service mobil", "service motor", "bengkel", "ganti oli", "tambal ban", "cuci mobil", "cuci motor"],
  "Transportasi Umum": ["gojek", "goride", "gocar", "grab", "grabcar", "maxim", "ojek", "ojol", "taksi", "taxi", "krl", "mrt", "lrt", "transjakarta", "busway", "angkot"],
  "Belanja Dapur": ["sayur", "beras", "telur", "daging", "minyak goreng", "galon", "gas", "sembako", "pasar", "belanja bulanan", "belanja mingguan", "groceries"],
  "Listrik": ["listrik", "pln", "token listrik"],
  "Air": ["pdam", "pam", "air"],
  "Internet": ["internet", "wifi", "indihome", "pulsa", "kuota", "paket data"],
  "Perlengkapan Rumah": ["sabun", "deterjen", "tisu", "perabot"],
  "ART / Asisten Rumah Tangga": ["art", "asisten rumah tangga", "gaji art", "gaji mbak", "gaji bibi"],
  "Perbaikan & Perawatan": ["tukang", "servis ac", "service ac", "renovasi", "perbaikan"],
  "Makan di Luar": ["makan", "makan siang", "makan malam", "sarapan", "kopi", "ngopi", "jajan", "resto", "restoran", "gofood", "grabfood", "shopeefood", "bakso", "warteg"],
  "Hiburan": ["nonton", "bioskop", "netflix", "spotify", "game", "konser"],
  "Liburan / Wisata": ["liburan", "hotel", "tiket pesawat", "tiket kereta", "wisata"],
  "Biaya Sekolah": ["spp", "uang sekolah", "sekolah"],
  "Les / Bimbel": ["les", "bimbel", "kursus"],
  "Buku & Alat Tulis": ["buku", "alat tulis"],
  "Uang Saku": ["uang saku", "uang jajan"],
  "Kesehatan Anak": ["dokter anak", "imunisasi", "vaksin anak"],
  "Pakaian": ["baju", "celana", "sepatu", "pakaian"],
  "Perawatan Diri": ["potong rambut", "salon", "skincare", "barbershop"],
  "Cicilan Rumah / KPR": ["kpr", "cicilan rumah"],
  "Cicilan Kendaraan": ["cicilan mobil", "cicilan motor"],
  "Asuransi": ["asuransi", "bpjs"],
  "Pajak": ["pajak", "pbb", "stnk"],
  "Gaji": ["gaji", "gajian"],
  "Bonus": ["bonus", "thr"],
  "Freelance": ["freelance"],
  "Hasil Investasi": ["dividen", "bunga deposito", "kupon"],
};

/** Kategori dengan frasa cocok terpanjang ("makan siang" menang atas "makan"); null bila tidak ada atau seri. */
export function matchCategory(text: string, categories: NamedCategory[]): NamedCategory | null {
  const t = norm(text);
  let best: NamedCategory | null = null;
  let score = 0;
  let tie = false;
  for (const c of categories) {
    const own = [norm(c.name), ...c.name.split("/").map(norm)];
    for (const phrase of [...own, ...(KEYWORDS[c.name] ?? []).map(norm)]) {
      if (!hasPhrase(t, phrase)) continue;
      const weight = phrase === "belanja" ? 1 : phrase.length; // kata umum: "belanja sayur" harus jadi Belanja Dapur
      if (weight > score) { best = c; score = weight; tie = false; }
      else if (weight === score && best?.id !== c.id) tie = true;
    }
  }
  return tie ? null : best;
}

/** Nama akun lengkap ("bca ayah") atau satu katanya ("bca"), asal hanya menunjuk satu akun. */
export function matchAccount(text: string, accounts: NamedAccount[]): { account: NamedAccount; phrase: string } | null {
  const t = norm(text);
  const full = accounts.filter((a) => hasPhrase(t, norm(a.name))).sort((a, b) => b.name.length - a.name.length)[0];
  if (full) return { account: full, phrase: norm(full.name) };
  // Satu kata hanya sah setelah "pakai/dari/via", supaya "kopi ayah" tidak dianggap akun "BCA Ayah".
  const m = t.match(/\b(?:pakai|pake|pk|dari|via|lewat|dgn|dengan|ke) (\w+)/);
  if (!m) return null;
  const hits = accounts.filter((a) => norm(a.name).split(" ").includes(m[1]));
  return hits.length === 1 ? { account: hits[0], phrase: m[1] } : null;
}

// ------------------------------------------------------------------ Satu baris pesan
const INCOME_RE = /\b(terima|diterima|dapat|dapet|gajian|pemasukan|uang masuk|masuk dari|income|cair)\b/i;
const EXPENSE_RE = /\b(bayar|beli|belanja|buat|untuk|pengeluaran|keluar)\b/i;
// Pindah uang antar akun dan bayar kartu kredit bukan pengeluaran; kalau dicatat di sini jadi terhitung dua kali.
const TRANSFER_RE = /\b(tarik tunai|ambil atm|setor tunai|top ?up|isi saldo|pindah(?:in|kan)? (?:uang|dana|saldo)|nabung|bayar (?:tagihan )?(?:kartu kredit|cc|paylater))\b/i;

export function parseLine(line: string, ctx: { today: string; categories: NamedCategory[]; accounts: NamedAccount[] }): LineResult {
  const text = line.replace(/\s+/g, " ").trim();
  if (TRANSFER_RE.test(text)) return { ok: false, reason: "transfer", text };
  const acc = matchAccount(text, ctx.accounts);
  if (acc && /\b(transfer|trf|tf)\b/i.test(text) && hasPhrase(norm(text), `ke ${acc.phrase}`)) return { ok: false, reason: "transfer", text };

  const dated = takeDate(text, ctx.today);
  if (!dated) return { ok: false, reason: "bad_date", text };
  const amounts = findAmounts(dated.rest);
  if (amounts.length === 0) return { ok: false, reason: "no_amount", text };
  if (amounts.length > 1) return { ok: false, reason: "many_amounts", text };
  const { value, match } = amounts[0];
  if (value > 999_999_999_999) return { ok: false, reason: "no_amount", text };

  const words = dated.rest.replace(match, " ").replace(/\s+/g, " ").trim();
  const expenseCats = ctx.categories.filter((c) => c.kind === "expense");
  const incomeCats = ctx.categories.filter((c) => c.kind === "income");
  const income = matchCategory(words, incomeCats);
  const expense = matchCategory(words, expenseCats);
  // "gaji 8jt" = pemasukan, tetapi "bayar gaji art 1jt" = pengeluaran.
  const type = INCOME_RE.test(words) || (income && !expense && !EXPENSE_RE.test(words)) ? "income" : "expense";
  return {
    ok: true,
    draft: {
      type,
      amount: value,
      occurred_on: dated.date,
      description: (words.replace(/^(bayar|beli|catat)\s+/i, "").replace(/^[\s\-•*:,.]+|[\s\-:,.]+$/g, "") || (type === "income" ? "Pemasukan" : "Pengeluaran")).slice(0, 280),
      category_id: (type === "income" ? income : expense)?.id ?? null,
      account_id: acc?.account.id ?? null,
    },
  };
}
