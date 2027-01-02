// Pembaca PDF tagihan kartu kredit. Murni aturan dan berjalan di perangkat pengguna: isi tagihan tidak dikirim ke mana pun.
// Susunan tiap bank berbeda, jadi hasil bacanya selalu diuji: tagihan lalu + semua transaksi harus sama dengan total tagihan.

/** Potongan teks yang berdekatan di satu baris. x = posisi kirinya di halaman. */
export interface Cell { x: number; text: string }
export type Line = Cell[];

export interface StatementRow {
  /** Urutan di PDF, dipakai sebagai kunci */
  key: number;
  date: string;
  description: string;
  /** Selalu positif */
  amount: number;
  /** true = mengurangi utang: pembayaran, refund, cashback */
  credit: boolean;
  /** 4 digit terakhir kartu, bila tagihannya memuat beberapa kartu */
  card: string | null;
}
export interface Statement {
  date: string | null;
  previous: number | null;
  total: number | null;
  rows: StatementRow[];
  cards: string[];
  /** Tagihan lalu + transaksi = total tagihan. Tanda semua baris terbaca. */
  balanced: boolean;
}

// ------------------------------------------------------------------ Tanggal
const MONTH: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8, ags: 8, sep: 9, oct: 10, okt: 10, nov: 11, nop: 11, dec: 12, des: 12 };
const MON = "(?:jan|feb|mar|apr|may|mei|jun|jul|aug|agu|agt|ags|sep|oct|okt|nov|nop|dec|des)";
const DATE = String.raw`\d{1,2}(?:[-/. ]\d{1,2}(?:[-/.](?:\d{4}|\d{2}))?|[-/. ]?${MON}[a-z]*(?:[-/. ,]{1,2}(?:20\d{2}|\d{2}(?![-/. ]?${MON})))?)(?![\d])`;

interface Day { d: number; m: number; y: number | null }
function readDay(raw: string): Day | null {
  const m = raw.toLowerCase().match(/^(\d{1,2})[-/. ]?([a-z]+|\d{1,2})(?:[-/. ,]+(\d{2,4}))?$/);
  if (!m) return null;
  const month = /^\d/.test(m[2]) ? Number(m[2]) : MONTH[m[2].slice(0, 3)];
  const d = Number(m[1]);
  if (!month || month > 12 || d < 1 || d > 31) return null;
  return { d, m: month, y: m[3] ? Number(m[3]) + (m[3].length === 2 ? 2000 : 0) : null };
}
const iso = ({ d, m }: Day, y: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
/** Tanpa tahun ("28/12"): tahun terakhir yang tidak melewati tanggal acuan, jadi Desember di tagihan Januari masuk tahun lalu. */
function resolve(day: Day, ref: string): string {
  if (day.y) return iso(day, day.y);
  const y = Number(ref.slice(0, 4));
  return iso(day, y) <= ref ? iso(day, y) : iso(day, y - 1);
}

// ------------------------------------------------------------------ Nominal
const AMOUNT = String.raw`(?:\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d{1,3}[.,]00)`;
const MARK = String.raw`(?:CR|KR|DB|DR|K|D|-)`;
const MONEY = String.raw`(?:rp\.?\s*|idr\s*)?([-(]?)\s*(?:rp\.?\s*)?(${AMOUNT})\)?\s*(${MARK}(?![a-z]))?`;
const moneyAll = () => new RegExp(String.raw`(?<![\d.,])${MONEY}(?![\d]|[.,]\d)`, "gi");

const toNumber = (raw: string) => Number(raw.replace(/[.,]\d{2}$/, "").replace(/[.,]/g, ""));
const isCredit = (lead: string, mark = "") => lead !== "" || /^(CR|KR|K|-)$/i.test(mark);

const ROW = new RegExp(String.raw`^(?:\d{1,3}\s{2,})?(${DATE})(?:\s+(${DATE}))?\s+(\S.*?)\s+${MONEY}\s*$`, "i");

// ------------------------------------------------------------------ Ringkasan
const PREVIOUS = /\b(?:tagihan|saldo|balance)\s+(?:bulan\s+|periode\s+)?(?:yang\s+)?(?:lalu|sebelumnya|terdahulu)\b|\bprevious\s+(?:statement\s+)?balance\b|\blast\s+(?:statement\s+)?balance\b/i;
const TOTAL = /\btotal\s+(?:seluruh\s+)?tagihan\b(?!\s+(?:bulan\s+lalu|sebelumnya))|\btagihan\s+(?:baru|bulan\s+ini|saat\s+ini)\b|\bjumlah\s+(?:seluruh\s+)?tagihan\b(?!\s+(?:bulan\s+lalu|sebelumnya))|\bnew\s+(?:statement\s+)?balance\b|\b(?:total|current|statement|closing)\s+(?:amount\s+due|balance)\b|\bsaldo\s+(?:akhir|baru|terhutang)\b/i;
const MINIMUM = /\bminimum\b|\bminimal\b/i;
const STATEMENT_DATE = /\b(?:tanggal|tgl\.?)\s+(?:cetak|tagihan|pencetakan|laporan|penagihan)\b|\bstatement\s+date\b|\bbilling\s+date\b|\bclosing\s+date\b/i;
const SUBTOTAL = /^\s*(?:sub\s*-?\s*total|total|jumlah)\b/i;
const PAYMENT = /\b(?:pembayaran|payment|autopay|auto\s*debe?t|pmt|setoran)\b/i;
const CARD = /(?:\d{4}[-\s]?[\dx*]{2,4}[-\s]?[x*\d]{2,4}[-\s]?|[x*]{4,}[-\s]?)(\d{4})(?!\d)/i;

export const isPayment = (description: string) => PAYMENT.test(description);
export const isFee = (description: string) => /\b(?:bunga|interest|denda|late\s+(?:charge|fee)|keterlambatan|biaya|fee|bea|m[ae]terai|stamp\s+duty|iuran|admin(?:istrasi)?|overlimit)\b/i.test(description);

const join = (l: Line) => l.map((c) => c.text).join("   ").trim();
const at = (l: Line, x: number) => [...l].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];

/** Nilai milik sebuah label: di kanannya pada baris yang sama, atau di bawahnya (tabel dengan judul kolom). Yang paling mungkin lebih dulu. */
function beside<T>(lines: Line[], label: RegExp, read: (text: string) => T[]): T[] {
  const near: T[] = [], below: T[] = [];
  lines.forEach((line, i) => {
    const c = line.findIndex((cell) => label.test(cell.text) && !MINIMUM.test(cell.text));
    if (c < 0) return;
    const own = line[c].text, tail = own.slice(own.search(label));
    const right = [tail, ...line.slice(c + 1).map((x) => x.text)];
    for (const text of right) {
      const found = read(text);
      if (found.length) { near.push(found[0]); break; }
      if (text !== tail && /[a-z]{3}/i.test(text)) break; // sudah label lain
    }
    for (const next of lines.slice(i + 1, i + 3)) {
      const cells = next.filter((x) => read(x.text).length);
      if (cells.length) { below.push(read(at(cells, line[c].x).text)[0]); break; }
    }
  });
  return [...near, ...below];
}
const readMoney = (text: string) => [...text.matchAll(moneyAll())].map((m) => toNumber(m[2]) * (isCredit(m[1], m[3]) ? -1 : 1));
const readDates = (text: string) => [...text.matchAll(new RegExp(String.raw`(?<![\d/.-])${DATE}`, "gi"))].map((m) => readDay(m[0])).filter((d): d is Day => d !== null && d.y !== null);

const signed = (r: { amount: number; credit: boolean }) => (r.credit ? -r.amount : r.amount);
export const sumRows = (rows: { amount: number; credit: boolean }[]) => rows.reduce((s, r) => s + signed(r), 0);

export function readStatement(lines: Line[], today: string): Statement {
  const printed = beside(lines, STATEMENT_DATE, readDates)[0];
  const date = printed ? iso(printed, printed.y!) : null;

  let card: string | null = null;
  const cards = new Set<string>();
  const found: (Omit<StatementRow, "date"> & { day: Day; marked: boolean })[] = [];
  for (const line of lines) {
    const text = join(line);
    const m = text.match(ROW);
    const day = m && readDay(m[1]);
    if (m && day) {
      const description = m[3].replace(/\s+/g, " ").trim();
      const amount = toNumber(m[5]);
      if (!amount || !/[a-z]{2}/i.test(description) || PREVIOUS.test(description) || TOTAL.test(description) || SUBTOTAL.test(description)) continue;
      found.push({ key: found.length, day, description: description.slice(0, 200), amount, credit: isCredit(m[4], m[6]), marked: Boolean(m[4] || m[6]), card });
      if (card) cards.add(card);
      continue;
    }
    const c = text.match(CARD);
    if (c) card = c[1];
  }

  // Tahun yang hilang diisi dari tanggal cetak; tanpa itu, dari hari ini.
  const rows: StatementRow[] = found.map(({ key, day, description, amount, credit, card }) => ({ key, description, amount, credit, card, date: resolve(day, date ?? today) }));
  const previous = beside(lines, PREVIOUS, readMoney), totals = beside(lines, TOTAL, readMoney);

  const fits = (list: StatementRow[]) => {
    for (const total of totals) for (const prev of previous) if (prev + sumRows(list) === total) return { total, prev };
    return null;
  };
  let hit = fits(rows), used = rows;
  if (!hit && found.some((r) => !r.marked && isPayment(r.description))) {
    // Sebagian bank tidak memberi tanda CR pada pembayaran. Diterima hanya kalau totalnya jadi pas.
    const flipped = rows.map((r, i) => (!found[i].marked && isPayment(r.description) ? { ...r, credit: true } : r));
    hit = fits(flipped);
    if (hit) used = flipped;
  }
  return { date: date ?? used.map((r) => r.date).sort().at(-1) ?? null, previous: hit?.prev ?? previous[0] ?? null, total: hit?.total ?? totals[0] ?? null, rows: used, cards: [...cards], balanced: hit !== null && used.length > 0 };
}

// ------------------------------------------------------------------ Contoh susunan untuk memperbaiki pembaca
const KEEP = new RegExp(String.raw`^(?:tagihan|saldo|bulan|lalu|sebelumnya|baru|ini|total|sub|subtotal|jumlah|minimum|pembayaran|payment|tanggal|tgl|transaksi|transaction|pembukuan|posting|keterangan|uraian|description|amount|cetak|jatuh|tempo|due|date|statement|balance|previous|new|limit|kredit|credit|kartu|card|nomor|no|bunga|denda|biaya|interest|fee|rp|idr|usd|cr|db|dr|kr|(?:jan|feb|mar|apr|may|mei|jun|jul|aug|agu|agt|sep|oct|okt|nov|dec|des)[a-z]{0,6})$`, "i");
/** Susunan PDF tanpa isinya: angka jadi 9 dan kata selain istilah tagihan jadi x. Aman dibagikan saat pembacaannya meleset. */
export const maskLayout = (lines: Line[]) => lines.map((l) => l.map((c) => c.text.replace(/\d/g, "9").replace(/\p{L}+/gu, (w) => (KEEP.test(w) ? w : "x".repeat(w.length)))).join("   ")).join("\n");
