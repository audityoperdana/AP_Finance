// Pembaca pesan WhatsApp: "bayar bensin 300rb" -> transaksi. Murni aturan, tanpa AI,
// jadi hasilnya selalu sama dan isi pesan tidak dikirim ke pihak ketiga.
import { MONTHS, MONTHS_SHORT } from "../format";

export interface NamedCategory { id: string; kind: "income" | "expense"; name: string }
export type AccountKindName = "cash" | "bank" | "e_wallet" | "savings" | "credit_card" | "loan";
export interface NamedAccount { id: string; name: string; kind: AccountKindName; owner_user_id: string | null }

export interface Draft {
  type: "income" | "expense";
  amount: number;
  occurred_on: string;
  description: string;
  category_id: string | null;
  account_id: string | null;
}
export type LineResult =
  | { ok: true; draft: Draft }
  | { ok: false; reason: "no_amount" | "many_amounts" | "transfer" | "bad_date"; text: string }
  | { ok: false; reason: "no_account"; text: string; asked: string }
  | { ok: false; reason: "many_accounts"; text: string; asked: string; options: NamedAccount[] };

export const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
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
export function takeDate(text: string, today: string): { date: string; rest: string } | null {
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

// ------------------------------------------------------------------ Akun ("bayar pakai apa")
// Nama bank/e-wallet dan sebutan lainnya. Sebutan `loose` juga kata sehari-hari ("dana darurat", "belajar mandiri"),
// jadi hanya dianggap akun setelah "pakai/dari/via" dan sejenisnya, atau di akhir pesan bila akunnya memang ada.
const PROVIDERS: { name: string; words: string[]; loose?: string[] }[] = [
  { name: "BCA", words: ["bca", "mybca", "klikbca"] },
  { name: "blu", words: ["blu bca"], loose: ["blu"] },
  { name: "Mandiri", words: ["livin", "bank mandiri"], loose: ["mandiri"] },
  { name: "BNI", words: ["bni", "wondr"] },
  { name: "BRI", words: ["bri", "brimo"] },
  { name: "BSI", words: ["bsi", "byond"] },
  { name: "BTN", words: ["btn"] },
  { name: "Sinar Mas", words: ["sinarmas", "sinar mas", "simobi"] },
  { name: "CIMB Niaga", words: ["cimb", "cimb niaga", "octo"] },
  { name: "Permata", words: ["permatabank", "bank permata"], loose: ["permata"] },
  { name: "Danamon", words: ["danamon"] },
  { name: "OCBC", words: ["ocbc", "nyala"] },
  { name: "Maybank", words: ["maybank"] },
  { name: "Panin", words: ["panin"] },
  { name: "Jago", words: ["bank jago"], loose: ["jago"] },
  { name: "SeaBank", words: ["seabank", "sea bank"] },
  { name: "Jenius", words: ["btpn"], loose: ["jenius"] },
  { name: "Neobank", words: ["neobank", "bank neo"], loose: ["neo"] },
  { name: "Flazz", words: ["flazz", "bca flazz", "flazz bca"] },
  { name: "e-money", words: ["e money", "emoney", "mandiri e money", "mandiri emoney", "e money mandiri", "emoney mandiri"] },
  { name: "GoPay", words: ["gopay", "go pay"] },
  { name: "GoPay Later", words: ["gopay later", "gopaylater"] },
  { name: "OVO", words: ["ovo"] },
  { name: "DANA", words: [], loose: ["dana"] },
  { name: "ShopeePay", words: ["shopeepay", "shopee pay", "spay"] },
  { name: "SPayLater", words: ["spaylater", "shopee paylater", "shopeepay later"] },
  { name: "LinkAja", words: ["linkaja", "link aja"] },
  { name: "Kredivo", words: ["kredivo"] },
  { name: "Akulaku", words: ["akulaku"] },
];
export const PREP = "pakai|pake|pk|via|lewat|dgn|dengan|dari";
const FILLER = "rekening|rek|bank|saldo|atm|qris|debit|debet|kartu|kredit|credit|card|cc|kk";
const CREDIT_RE = new RegExp(`\\b(?:kartu kredit|credit card|cc)\\b|\\b(?:${PREP}) kk\\b`);
const CASH_RE = /\b(?:tunai|cash|kontan)\b/;

export type AccountMatch =
  | { kind: "one"; account: NamedAccount; phrase: string }
  | { kind: "none"; asked: string }
  | { kind: "many"; asked: string; options: NamedAccount[] };

const providerOf = (name: string): string | null => {
  const t = norm(name);
  let best: { name: string; length: number } | null = null;
  for (const p of PROVIDERS) for (const w of [...p.words, ...(p.loose ?? [])]) {
    if (hasPhrase(t, w) && w.length > (best?.length ?? 0)) best = { name: p.name, length: w.length };
  }
  return best?.name ?? null;
};

/** Akun yang disebut di pesan. null = tidak menyebut akun, jadi pakai akun bawaan. */
export function matchAccount(text: string, accounts: NamedAccount[], userId?: string): AccountMatch | null {
  const t = norm(text);
  const credit = CREDIT_RE.test(t);
  const pick = (hits: NamedAccount[], asked: string, phrase: string): AccountMatch => {
    // Suami dan istri bisa sama-sama punya BCA: dahulukan milik pengirim pesan.
    const mine = hits.filter((a) => userId && a.owner_user_id === userId);
    const left = mine.length ? mine : hits;
    if (left.length === 1) return { kind: "one", account: left[0], phrase };
    return left.length ? { kind: "many", asked, options: left } : { kind: "none", asked };
  };

  const pool = credit ? accounts.filter((a) => a.kind === "credit_card") : accounts;
  // Akun bernama "DANA" ikut aturan `loose`, supaya "dana darurat" tidak terbaca sebagai akun.
  const loose = (a: NamedAccount) => PROVIDERS.some((p) => p.loose?.includes(norm(a.name)));
  const full = pool.filter((a) => !loose(a) && hasPhrase(t, norm(a.name))).sort((a, b) => norm(b.name).length - norm(a.name).length);
  if (full.length) {
    const phrase = norm(full[0].name);
    return pick(full.filter((a) => norm(a.name) === phrase), full[0].name, phrase);
  }

  // Bank/e-wallet: yang didahului "pakai/via/dari" menang, lalu sebutan terpanjang ("gopay later" di atas "gopay").
  const tail = ` ${norm(findAmounts(text).reduce((rest, a) => rest.replace(a.match, " "), text))}`; // "kopi mandiri 20rb"
  let found: { name: string; word: string; explicit: boolean; loose: boolean } | null = null;
  for (const p of PROVIDERS) for (const [words, loose] of [[p.words, false], [p.loose ?? [], true]] as const) for (const word of words) {
    if (!hasPhrase(t, word)) continue;
    const prefixed = new RegExp(`\\b(?:${PREP}) (?:(?:${FILLER}) )*${word}\\b`).test(t);
    const last = tail.endsWith(` ${word}`);
    if (loose && !prefixed && !last) continue;
    const explicit = prefixed || (last && !loose);
    if (!found || Number(explicit) > Number(found.explicit) || (explicit === found.explicit && word.length > found.word.length)) found = { name: p.name, word, explicit, loose };
  }
  if (found) {
    const { name, word, explicit } = found;
    const hits = pool.filter((a) => providerOf(a.name) === name);
    // "pakai bca" berarti rekening BCA; kartu kreditnya disebut "kartu kredit bca".
    const plain = credit ? hits : hits.filter((a) => a.kind !== "credit_card");
    if (hits.length || explicit || credit) return pick(plain.length ? plain : hits, credit ? `kartu kredit ${name}` : name, word);
  } else if (credit) return pick(pool, "kartu kredit", "");
  else if (CASH_RE.test(t)) return pick(accounts.filter((a) => a.kind === "cash"), "tunai", t.match(CASH_RE)![0]);

  // Satu kata dari nama akun hanya sah setelah "pakai/dari/via", supaya "kopi ayah" tidak dianggap akun "BCA Ayah".
  const m = t.match(new RegExp(`\\b(${PREP}|ke) (?:(?:${FILLER}) )*(\\w+)`));
  if (!m) return null;
  const hits = accounts.filter((a) => norm(a.name).split(" ").includes(m[2]));
  if (!hits.length) return null;
  const match = pick(hits, m[2], m[2]);
  // "uang dari ayah" biasanya orangnya, bukan akunnya.
  return match.kind === "many" && /^(dari|ke|dengan|dgn)$/.test(m[1]) ? null : match;
}

/** Buang "pakai BCA" dari keterangan; akunnya sudah tercatat sendiri. */
function dropAccount(text: string, phrase: string): string {
  const words = phrase.split(" ").filter(Boolean).join("[\\s.-]*");
  const re = words
    ? new RegExp(`\\b(?:${PREP})\\s+(?:(?:${FILLER})\\s+)*${words}\\b`, "i")
    : new RegExp(`\\b(?:${PREP})\\s+(?:kartu kredit|credit card|cc|kk)\\b`, "i");
  return text.replace(re, " ");
}

// ------------------------------------------------------------------ Satu baris pesan
const INCOME_RE = /\b(terima|diterima|dapat|dapet|gajian|pemasukan|uang masuk|masuk dari|income|cair|dikasih)\b/i;
const EXPENSE_RE = /\b(bayar|beli|belanja|buat|untuk|pengeluaran|keluar)\b/i;
// Pindah uang antar akun dan bayar kartu kredit bukan pengeluaran; kalau dicatat di sini jadi terhitung dua kali.
const TRANSFER_RE = /\b(tarik tunai|ambil atm|setor tunai|top ?up|isi saldo|pindah(?:in|kan)? (?:uang|dana|saldo)|nabung|bayar (?:tagihan )?(?:kartu kredit|cc|paylater))\b/i;

export interface ReadContext { today: string; categories: NamedCategory[]; accounts: NamedAccount[]; userId?: string }

/** null = pindah uang antar akun. Selain itu: teks untuk mencari akun asal ("transfer ke bni ibu": BNI itu tujuan, bukan asal uangnya). */
export function accountSource(text: string, accounts: NamedAccount[]): string | null {
  if (TRANSFER_RE.test(text)) return null;
  if (!/\b(transfer|trf|tf)\b/i.test(text)) return text;
  const to = text.match(/\bke\s+.*?(?=\s+(?:pakai|pake|pk|via|lewat|dari)\s|$)/i)?.[0];
  if (!to) return text;
  return matchAccount(to, accounts)?.kind === "one" ? null : text.replace(to, " ");
}

/** Jenis, keterangan, dan kategori dari sisa kalimat setelah tanggal dan nominalnya diambil. */
export function describeWords(rest: string, accountPhrase: string | null, categories: NamedCategory[]): Pick<Draft, "type" | "description" | "category_id"> {
  const words = (accountPhrase === null ? rest : dropAccount(rest, accountPhrase)).replace(/\s+/g, " ").trim();
  const income = matchCategory(words, categories.filter((c) => c.kind === "income"));
  const expense = matchCategory(words, categories.filter((c) => c.kind === "expense"));
  // "gaji 8jt" = pemasukan, tetapi "bayar gaji art 1jt" = pengeluaran.
  const type = INCOME_RE.test(words) || (income && !expense && !EXPENSE_RE.test(words)) ? "income" : "expense";
  return {
    type,
    description: (words.replace(/^(bayar|beli|catat)\s+/i, "").replace(/^[\s\-•*:,.]+|[\s\-:,.]+$/g, "") || (type === "income" ? "Pemasukan" : "Pengeluaran")).slice(0, 280),
    category_id: (type === "income" ? income : expense)?.id ?? null,
  };
}

export function parseLine(line: string, ctx: ReadContext): LineResult {
  const text = line.replace(/\s+/g, " ").trim();
  const source = accountSource(text, ctx.accounts);
  if (source === null) return { ok: false, reason: "transfer", text };
  const acc = matchAccount(takeDate(source, ctx.today)?.rest ?? source, ctx.accounts, ctx.userId);

  const dated = takeDate(text, ctx.today);
  if (!dated) return { ok: false, reason: "bad_date", text };
  const amounts = findAmounts(dated.rest);
  if (amounts.length === 0) return { ok: false, reason: "no_amount", text };
  if (amounts.length > 1) return { ok: false, reason: "many_amounts", text };
  const { value, match } = amounts[0];
  if (value > 999_999_999_999) return { ok: false, reason: "no_amount", text };

  if (acc?.kind === "none") return { ok: false, reason: "no_account", text, asked: acc.asked };
  if (acc?.kind === "many") return { ok: false, reason: "many_accounts", text, asked: acc.asked, options: acc.options };

  return {
    ok: true,
    draft: {
      ...describeWords(dated.rest.replace(match, " "), acc ? acc.phrase : null, ctx.categories),
      amount: value,
      occurred_on: dated.date,
      account_id: acc?.account.id ?? null,
    },
  };
}
