// Pembaca ucapan: "tadi beli bensin lima puluh ribu pakai BCA terus makan siang tiga puluh ribu" -> dua transaksi.
// Aturan kalimatnya sama dengan WhatsApp. Yang khusus di sini: angka yang diucapkan dengan kata, dan memecah
// satu ucapan menjadi beberapa transaksi. Yang meragukan tidak ditolak, tetapi ditandai untuk layar pengecekan.
import { MONTHS } from "../format";
import { accountSource, describeWords, findAmounts, matchAccount, norm, PREP, takeDate, type Draft, type ReadContext } from "../whatsapp/parse";

export type SpokenIssue = "no_amount" | "many_amounts" | "bad_date" | "no_account" | "many_accounts" | "transfer";
export interface SpokenEntry extends Omit<Draft, "amount"> {
  text: string;
  amount: number | null;
  /** Semua nominal yang terdengar, bila lebih dari satu. */
  amounts: number[];
  /** Nama akun yang disebut tetapi tidak ditemukan atau ada beberapa. */
  asked: string | null;
  issues: SpokenIssue[];
}

// ------------------------------------------------------------------ Angka dalam kata
const ONES: Record<string, number> = { nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 };
const SCALE: Record<string, number> = { ribu: 1e3, rb: 1e3, juta: 1e6, jt: 1e6, miliar: 1e9, milyar: 1e9 };
const WHOLE: Record<string, number> = { seribu: 1e3, sejuta: 1e6, semiliar: 1e9, semilyar: 1e9, seceng: 1e3, goceng: 5e3, ceban: 1e4, noban: 2e4, goban: 5e4 };
const DIGITS = /^\d+(?:[.,]\d+)?$/;
const MONTH_WORDS = new Set(MONTHS.map((m) => m.toLowerCase()));

/** Bilangan di bawah seribu mulai dari kata ke-i: "dua ratus lima puluh", "dua lima" (= 25), "1,5", "satu setengah". */
function readSmall(w: string[], i: number): { value: number; next: number } | null {
  const start = i;
  let value = 0;
  if (DIGITS.test(w[i] ?? "")) {
    // "25.000 ribu" bukan cara orang menyebut angka; biarkan apa adanya.
    if (/[.,]\d{3}$/.test(w[i])) return null;
    value = Number(w[i].replace(",", "."));
    i++;
  } else {
    if (w[i] === "seratus") { value += 100; i++; } else if (w[i] in ONES && w[i + 1] === "ratus") { value += ONES[w[i]] * 100; i += 2; }
    if (w[i] === "sepuluh") { value += 10; i++; } else if (w[i] === "sebelas") { value += 11; i++; }
    else if (w[i] in ONES && w[i + 1] === "belas") { value += 10 + ONES[w[i]]; i += 2; }
    else if (w[i] in ONES && w[i + 1] === "puluh") {
      value += ONES[w[i]] * 10; i += 2;
      if (w[i] in ONES && !["puluh", "belas", "ratus"].includes(w[i + 1])) { value += ONES[w[i]]; i++; }
    } else if (w[i] in ONES && !["puluh", "belas", "ratus"].includes(w[i + 1])) {
      if (w[i + 1] in ONES && w[i + 2] in SCALE) { value += ONES[w[i]] * 10 + ONES[w[i + 1]]; i += 2; } // "dua lima ribu"
      else { value += ONES[w[i]]; i++; }
    }
  }
  if (w[i] === "setengah" && w[i + 1] in SCALE) { value += 0.5; i++; }
  return i > start ? { value, next: i } : null;
}

/** Bilangan utuh mulai dari kata ke-i, mis. "dua juta lima ratus ribu". Satuan harus mengecil, jadi "50 ribu 30 ribu" tetap dua angka. */
function readNumber(w: string[], i: number): { value: number; next: number } | null {
  let total = 0;
  let next = i;
  let limit = Infinity;
  for (;;) {
    if (w[next] in WHOLE && WHOLE[w[next]] < limit) { total += WHOLE[w[next]]; limit = WHOLE[w[next]] >= 1e6 ? 1e6 : 1e3; next++; if (limit === 1e3) break; continue; }
    const small = readSmall(w, next);
    if (!small) break;
    const scale = SCALE[w[small.next]];
    if (scale) {
      if (scale >= limit) break;
      total += small.value * scale; limit = scale; next = small.next + 1;
      continue;
    }
    // Sisa tanpa satuan hanya sah sebagai ratusan: "dua ribu lima ratus". "dua juta lima ratus" sering berarti 2,5 juta, jadi tidak ditebak.
    if (limit === Infinity || (limit === 1e3 && small.value >= 100 && Number.isInteger(small.value))) { total += small.value; next = small.next; }
    break;
  }
  return next > i ? { value: Math.round(total * 100) / 100, next } : null;
}

/** "lima puluh ribu" -> "50000", "2 juta 500 ribu" -> "2500000". Jumlah barang ("dua kopi") dibiarkan sebagai kata. */
export function wordsToNumbers(text: string): string {
  const parts = text.split(/(\s+)/); // kata di indeks genap, spasi di indeks ganjil
  const raw = parts.filter((_, i) => i % 2 === 0);
  const words = raw.map((p) => p.toLowerCase().replace(/[.,;:!?]+$/, ""));
  const out: string[] = [];
  for (let i = 0; i < raw.length; ) {
    let n = readNumber(words, i);
    // Tanda baca di tengah memutus bilangan: "makan dua ribu, lima ratus ..."
    if (n && raw.slice(i, n.next - 1).some((p, k) => p.toLowerCase() !== words[i + k])) n = null;
    const inDate = n && (["tanggal", "tgl"].includes(words[i - 1]) || MONTH_WORDS.has(words[n.next]));
    if (n && Number.isInteger(n.value) && (n.value >= 500 || (inDate && n.value <= 31))) {
      out.push(String(n.value) + (raw[n.next - 1].match(/[.,;:!?]+$/)?.[0] ?? ""));
      i = n.next;
    } else {
      // Angka kecil dilompati utuh, supaya "dua" dari "dua lima" tidak dibaca ulang sepotong-sepotong.
      const end = n ? n.next : i + 1;
      out.push(...raw.slice(i, end));
      i = end;
    }
  }
  return out.join(" ").trim();
}

// ------------------------------------------------------------------ Memecah ucapan
const STRONG = "lalu|terus|trus|kemudian|habis itu|abis itu|setelah itu|selanjutnya";
const WEAK = "dan|sama|plus|serta";
const WEAK_RE = new RegExp(`^(?:,|\\s+(?:${WEAK})\\s)`, "i");
const CORRECTION = /\b(eh|bukan|ralat|maksudnya|maksud saya|salah|jadi|sampai|diskon)\b/i;
const TAIL_RE = new RegExp(`^(?:${PREP}|tunai|cash|kontan|kemarin|kemaren|hari ini|tadi (?:pagi|siang|sore|malam)|tanggal|tgl)\\b`, "i");
const LEAD_VERB = /^(?:(?:tadi|aku|saya|barusan|catat|bayar|keluar|habis|abis|dapat|terima|ada)\s+)*/i;

const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.;:&+]+|[\s,;:&+]+$/g, "");

/** Potongan berisi beberapa nominal tanpa jeda ("bensin 50 ribu makan 30 ribu") dipotong per nominal. */
function cutByAmount(seg: string, ctx: ReadContext): string[] {
  const amounts = findAmounts(seg);
  if (amounts.length < 2) return [seg];
  const spans: { start: number; end: number }[] = [];
  let from = 0;
  for (const a of amounts) {
    const start = seg.indexOf(a.match, from);
    spans.push({ start, end: start + a.match.length });
    from = start + a.match.length;
  }
  const between = spans.slice(1).map((s, i) => seg.slice(spans[i].end, s.start));
  if (between.some((b) => !/[a-z]{3}/i.test(b) || CORRECTION.test(b))) return [seg]; // "50 ribu eh 60 ribu": biar orangnya yang memilih
  const amountFirst = seg.replace(LEAD_VERB, "").startsWith(amounts[0].match);
  const cuts = amountFirst ? spans.slice(1).map((s) => s.start) : spans.slice(0, -1).map((s) => s.end);
  const out = [0, ...cuts].map((c, i) => tidy(seg.slice(c, cuts[i] ?? seg.length)));
  // "bensin 50 ribu pakai bca makan 30 ribu": BCA milik bensin, bukan makan.
  for (let i = 1; i < out.length; i++) {
    const w = out[i].split(" ");
    if (!new RegExp(`^(?:${PREP})$`, "i").test(w[0])) continue;
    for (let k = 2; k <= Math.min(4, w.length - 1); k++) {
      if (!matchAccount(w.slice(0, k).join(" "), ctx.accounts, ctx.userId)) continue;
      out[i - 1] += ` ${w.slice(0, k).join(" ")}`;
      out[i] = w.slice(k).join(" ");
      break;
    }
  }
  return out;
}

export function splitSpoken(text: string, ctx: ReadContext): string[] {
  const pieces = text.split(new RegExp(`(\\n+|[.!?;]\\s+|,\\s+|\\s+(?:${STRONG}|${WEAK})\\s+)`, "i"));
  const out: string[] = [];
  let held = "";
  for (let i = 0; i < pieces.length; i += 2) {
    const sep = i ? pieces[i - 1] : "";
    const piece = tidy(pieces[i]);
    if (!piece) continue;
    const join = new RegExp(`(?:${STRONG}|${WEAK})`, "i").test(sep) ? sep : " ";
    if (!held && out.length && TAIL_RE.test(piece) && !findAmounts(piece).length) { out[out.length - 1] += ` ${piece}`; continue; }
    // "Beli bensin. Makan 50 ribu": dua hal berbeda, jadi bensin tampil sendiri dengan nominal kosong.
    const topic = (s: string) => describeWords(s, null, ctx.categories).category_id;
    if (held && !WEAK_RE.test(sep) && topic(held) && topic(piece) && topic(held) !== topic(piece)) { out.push(held); held = ""; }
    held = held ? held + join + piece : piece;
    if (findAmounts(held).length) { out.push(held); held = ""; }
  }
  // Sisa tanpa nominal tetap ditampilkan supaya tidak hilang diam-diam; satu kata seperti "makasih" diabaikan.
  if (held && (!out.length || held.split(" ").length > 1)) out.push(held);
  return out.flatMap((s) => cutByAmount(s, ctx)).filter(Boolean);
}

// ------------------------------------------------------------------ Satu ucapan
const LEAD_RE = /^(?:(?:tolong|catatkan|catat|pengeluaran|pemasukan|aku|saya|gue|tadi|barusan|habis|abis|sudah|udah|baru|saja|aja|ada|keluar|uang|hmm+|eh|oke|ya|dan|sama|terus|lalu)\b[\s,:]*)+/i;
const VERB_RE = /^(?:bayar|beli|buat|untuk|terima|dapat|dapet)\s+/i;
const TRAIL_RE = /(?:\s+(?:sebesar|seharga|senilai|harganya|totalnya|total|habis|ya|aja|saja|dong|nih|tunai|cash|kontan|eh|bukan|ralat|maksudnya))+$/i;

function cleanDescription(d: string, type: Draft["type"]): string {
  const s = d.replace(/\b(?:sebesar|seharga|senilai)\b/gi, " ").replace(/\s+/g, " ").trim().replace(LEAD_RE, "").replace(VERB_RE, "").replace(TRAIL_RE, "").replace(/^[\s,.]+|[\s,.]+$/g, "");
  const out = s || (type === "income" ? "Pemasukan" : "Pengeluaran");
  return out[0].toUpperCase() + out.slice(1);
}

/** "dua juta lima ratus": biasanya 2.500.000, kadang 2.000.500. Keduanya ditawarkan. */
function choices(values: number[]): number[] {
  const [a, b] = values;
  return values.length === 2 && a >= 1e6 && b >= 100 && b < 1000 ? [a + b * 1000, a + b] : [...new Set(values)];
}

/** Baca satu ucapan menjadi daftar transaksi untuk dicek. Tidak pernah menebak nominal atau akun yang meragukan. */
export function readSpoken(spoken: string, ctx: ReadContext): SpokenEntry[] {
  const text = wordsToNumbers(
    spoken.slice(0, 2000).replace(/\brp\.?\s*(?=\d)/gi, "Rp ").replace(/(\d)\s*(?:rupiah|perak)\b/gi, "$1").replace(/[^\S\n]+/g, " "),
  ).replace(/\s*\b(?:rupiah|perak)\b/gi, "");

  let carried: string | null = null; // "kemarin beli bensin 50 ribu dan makan 30 ribu": dua-duanya kemarin
  return splitSpoken(text, ctx).slice(0, 20).map((seg, i) => {
    const issues: SpokenIssue[] = [];
    const source = accountSource(seg, ctx.accounts);
    if (source === null) issues.push("transfer");

    const dated = takeDate(seg, ctx.today);
    if (!dated) issues.push("bad_date");
    const hasDate = !dated || dated.rest !== seg;
    if (i === 0 && dated && hasDate && !norm(seg).startsWith(norm(dated.rest).split(" ")[0])) carried = dated.date;
    const rest = dated?.rest ?? seg;

    const amounts = findAmounts(rest).filter((a) => a.value <= 999_999_999_999);
    if (!amounts.length) issues.push("no_amount");
    if (amounts.length > 1) issues.push("many_amounts");

    const from = source ?? seg;
    const acc = matchAccount(takeDate(from, ctx.today)?.rest ?? from, ctx.accounts, ctx.userId);
    if (acc?.kind === "none") issues.push("no_account");
    if (acc?.kind === "many") issues.push("many_accounts");

    const words = describeWords(amounts.reduce((r, a) => r.replace(a.match, " "), rest), acc?.kind === "one" ? acc.phrase : acc ? norm(acc.asked) : null, ctx.categories);
    return {
      text: seg,
      type: words.type,
      description: cleanDescription(words.description, words.type).slice(0, 280),
      category_id: words.category_id,
      amount: amounts.length === 1 ? amounts[0].value : null,
      amounts: amounts.length > 1 ? choices(amounts.map((a) => a.value)) : [],
      occurred_on: dated ? (hasDate ? dated.date : carried ?? dated.date) : ctx.today,
      account_id: acc?.kind === "one" ? acc.account.id : null,
      asked: acc && acc.kind !== "one" ? acc.asked : null,
      issues,
    };
  });
}
