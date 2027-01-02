/**
 * Pustaka logo terpusat: satu daftar untuk semua bank, dompet digital, dan aplikasi.
 *
 * Mengganti logo  : timpa public/logos/<slug>.svg (atau jalankan `npm run logos`).
 * Menambah logo   : taruh filenya di public/logos, lalu tambah satu baris di sini.
 * Tanpa deploy    : Pengaturan > Pustaka logo. Logo milik keluarga menimpa bawaan dengan slug yang sama.
 * Komponen tidak pernah menyebut file logo; mereka hanya memakai slug lewat <BrandLogo>.
 */

export type BrandKind = "bank" | "wallet" | "app";
export interface CardTheme { from: string; to: string; ink: "light" | "dark" }

export interface Brand {
  slug: string;
  name: string;
  kind: BrandKind;
  category: BrandCategory;
  /** Alamat gambar. null = belum ada logo resmi, tampilkan inisial. */
  logo: string | null;
  /** Kata kunci pencarian tambahan */
  keywords?: string;
  /** Logo sudah berupa ikon kotak penuh: tampilkan tanpa jarak tepi */
  fill?: boolean;
  theme?: CardTheme;
  custom?: boolean;
}

export const BRAND_CATEGORIES = [
  "Bank", "Dompet digital", "Hiburan & streaming", "Produktivitas & AI", "Cloud", "Belanja", "Transportasi & gaya hidup", "Internet & utilitas", "Lainnya",
] as const;
export type BrandCategory = (typeof BRAND_CATEGORIES)[number];

const t = (from: string, to: string, ink: CardTheme["ink"] = "light"): CardTheme => ({ from, to, ink });
type Extra = Partial<Pick<Brand, "keywords" | "fill" | "theme" | "logo">>;
const make = (kind: BrandKind, category: BrandCategory) => (slug: string, name: string, extra: Extra = {}): Brand => ({ slug, name, kind, category, logo: `/logos/${slug}.svg`, ...extra });

const bank = (slug: string, name: string, theme: CardTheme, keywords?: string) => make("bank", "Bank")(slug, name, { theme, keywords });
const wallet = (slug: string, name: string, theme: CardTheme, keywords?: string) => make("wallet", "Dompet digital")(slug, name, { theme, keywords });
const fun = make("app", "Hiburan & streaming");
const work = make("app", "Produktivitas & AI");
const cloud = make("app", "Cloud");
const shop = make("app", "Belanja");
const life = make("app", "Transportasi & gaya hidup");
const util = make("app", "Internet & utilitas");

/** Warna utama aplikasi untuk layar penuh "Tinjau langganan". Digelapkan bila perlu agar teks putih >= 4.5:1. */
const APP_TINT: Record<string, string> = {
  netflix: "#b00710", spotify: "#0f7a38", youtube: "#c4161c", "youtube-music": "#b3122a", "disney-plus": "#0b5c6e", vidio: "#c01f3a", viu: "#7a5a00", iqiyi: "#0a7a3a",
  "apple-tv": "#33333a", "prime-video": "#0b6aa8", "hbo-max": "#4b1fb0", catchplay: "#b03e08", maxstream: "#a8184e", crunchyroll: "#b04600", bilibili: "#b8326a", "apple-music": "#c81e4a",
  joox: "#0b7a40", "playstation-plus": "#0a4fb3", xbox: "#107c10", steam: "#1b3a5c", nintendo: "#c4161c", chatgpt: "#0b6b56", claude: "#a84b2a", gemini: "#3158d4", perplexity: "#14606b",
  copilot: "#6a3fc4", midjourney: "#33333a", cursor: "#33333a", canva: "#6a2fd0", "adobe-cc": "#b3122a", "microsoft-365": "#b0400d", notion: "#3a3a42", figma: "#a8401c", github: "#24292f",
  zoom: "#0b5cdb", capcut: "#33333a", grammarly: "#0b7560", duolingo: "#387800", linkedin: "#0a66c2", telegram: "#1b70a6", x: "#2b2b31", nordvpn: "#3a52d0", "1password": "#0b55c0",
  "google-one": "#1f5fd0", icloud: "#186cc2", dropbox: "#0b55e0", shopee: "#c23a15", tokopedia: "#0a7a3a", lazada: "#2a1a9c", blibli: "#0b6cb2", bukalapak: "#b01650", tiktok: "#33333a",
  "google-play": "#0a7556", grab: "#007a37", gojek: "#0a7a2c", traveloka: "#0a6cb0", kai: "#2b3990", strava: "#b83c00", indihome: "#c4161c", telkomsel: "#c01a22", xl: "#1b4fb0", im3: "#8a5c00",
  three: "#7a1fa0", smartfren: "#c01a50", byu: "#0b70a0", biznet: "#1b4fa8", myrepublic: "#6a1fa0", "first-media": "#1b5fa8", pln: "#0b6a90", bpjs: "#0a7542",
};
const SPARE_TINTS = ["#2f54eb", "#0b7d42", "#c2410c", "#c91f7c", "#7338ea", "#08769a"];

/** Merek tanpa warna sendiri mendapat warna tetap berdasarkan namanya. */
export function brandTint(brand: Brand | undefined, name: string): string {
  if (brand && APP_TINT[brand.slug]) return APP_TINT[brand.slug];
  return SPARE_TINTS[[...(brand?.slug ?? name)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % SPARE_TINTS.length];
}

/** Warna kartu mengikuti identitas tiap bank; teksnya diuji >= 4.5:1 di tests/brands.test.ts. */
export const BUILTIN_BRANDS: Brand[] = [
  bank("bca", "BCA", t("#0a5fb4", "#062f6b"), "bank central asia"),
  bank("bri", "BRI", t("#0b57b8", "#04285c"), "bank rakyat indonesia brimo"),
  bank("mandiri", "Bank Mandiri", t("#0a4a8f", "#04203f"), "livin"),
  bank("bni", "BNI", t("#00697a", "#003a47"), "bank negara indonesia wondr"),
  bank("btn", "BTN", t("#1257c9", "#0a2a73"), "bank tabungan negara"),
  bank("cimb-niaga", "CIMB Niaga", t("#a50f1c", "#4d050c"), "octo"),
  bank("danamon", "Danamon", t("#a34700", "#5a2500")),
  bank("permata", "PermataBank", t("#1f5f9f", "#0d2f5c"), "permata bank"),
  bank("maybank", "Maybank Indonesia", t("#ffcf33", "#f0b400", "dark")),
  bank("ocbc", "OCBC", t("#c4161c", "#6b0a0e"), "nisp"),
  bank("panin", "Panin Bank", t("#0d5ea8", "#07305c")),
  bank("mega", "Bank Mega", t("#4a4d55", "#1e2025")),
  bank("bsi", "BSI", t("#00746f", "#003f3d"), "bank syariah indonesia byond"),
  bank("jago", "Bank Jago", t("#ffb629", "#f59a00", "dark")),
  bank("seabank", "SeaBank", t("#b84300", "#6a2400"), "sea bank"),
  bank("allo", "Allo Bank", t("#ffc845", "#f2a900", "dark")),
  bank("blu", "blu by BCA Digital", t("#007a88", "#00424c"), "bca digital"),
  bank("neobank", "neobank", t("#ffd21f", "#f7b500", "dark"), "bnc bank neo commerce"),
  bank("jenius", "Jenius", t("#00719f", "#003c5a"), "btpn smbc"),
  bank("superbank", "Superbank", t("#14463c", "#04211d")),
  bank("krom", "Krom Bank", t("#5b2fc2", "#2c1169")),
  bank("saqu", "Bank Saqu", t("#2a4fd0", "#142769")),
  bank("bank-jakarta", "Bank Jakarta", t("#b3261e", "#5c0f0b"), "bank dki jakone"),
  bank("bjb", "bank bjb", t("#1c5680", "#0c2b43")),
  bank("uob", "UOB Indonesia", t("#0b3a82", "#041a3e"), "tmrw"),
  bank("hsbc", "HSBC", t("#4b4f54", "#1d1f22")),
  bank("smbc", "SMBC Indonesia", t("#0f5a43", "#052c20"), "btpn"),
  bank("muamalat", "Bank Muamalat", t("#5b2a86", "#2b1143")),
  bank("bca-syariah", "BCA Syariah", t("#00728a", "#003c4a")),
  bank("raya", "Bank Raya", t("#0a4f9e", "#052650")),
  bank("aladin", "Bank Aladin Syariah", t("#1f2fb8", "#0d1560")),
  bank("citibank", "Citi", t("#0a4c91", "#042447"), "citibank"),

  wallet("gopay", "GoPay", t("#00718a", "#003b49"), "gojek"),
  wallet("ovo", "OVO", t("#4c2a86", "#251142")),
  wallet("dana", "DANA", t("#0b62c4", "#063472")),
  wallet("shopeepay", "ShopeePay", t("#b93a1b", "#6b1b08"), "spay shopee pay"),
  wallet("linkaja", "LinkAja", t("#c01a22", "#680a0f"), "link aja"),
  wallet("qris", "QRIS", t("#3b4048", "#17191d")),
  wallet("astrapay", "AstraPay", t("#0f3fa8", "#071f56")),
  wallet("isaku", "i.saku", t("#0c5aa6", "#062c54"), "indomaret"),
  wallet("doku", "DOKU", t("#b3161b", "#5e090c")),
  wallet("paypal", "PayPal", t("#0b3b8c", "#051c45")),
  wallet("emoney", "Mandiri e-money", t("#a34700", "#5a2500"), "emoney e-toll etoll kartu tol uang elektronik"),
  wallet("flazz", "Flazz", t("#0b6cb2", "#063a66"), "bca flazz e-toll kartu tol uang elektronik"),
  wallet("kredivo", "Kredivo", t("#0b628c", "#053248"), "paylater"),
  wallet("akulaku", "Akulaku", t("#bd1f1f", "#630c0c"), "paylater"),

  fun("netflix", "Netflix"),
  fun("spotify", "Spotify", { keywords: "musik" }),
  fun("youtube", "YouTube Premium"),
  fun("youtube-music", "YouTube Music"),
  fun("disney-plus", "Disney+", { keywords: "hotstar" }),
  fun("vidio", "Vidio"),
  fun("viu", "Viu"),
  fun("iqiyi", "iQIYI", { logo: null }),
  fun("apple-tv", "Apple TV+"),
  fun("prime-video", "Amazon Prime Video"),
  fun("hbo-max", "HBO Max"),
  fun("catchplay", "CATCHPLAY+"),
  fun("maxstream", "MAXstream"),
  fun("crunchyroll", "Crunchyroll", { keywords: "anime" }),
  fun("bilibili", "Bstation", { keywords: "bilibili" }),
  fun("apple-music", "Apple Music", { fill: true }),
  fun("joox", "JOOX"),
  fun("playstation-plus", "PlayStation Plus"),
  fun("xbox", "Xbox Game Pass"),
  fun("steam", "Steam"),
  fun("nintendo", "Nintendo Switch Online"),

  work("chatgpt", "ChatGPT", { keywords: "openai" }),
  work("claude", "Claude", { keywords: "anthropic" }),
  work("gemini", "Google Gemini", { keywords: "google ai" }),
  work("perplexity", "Perplexity"),
  work("copilot", "Microsoft Copilot"),
  work("midjourney", "Midjourney"),
  work("cursor", "Cursor"),
  work("canva", "Canva"),
  work("adobe-cc", "Adobe Creative Cloud", { keywords: "photoshop illustrator" }),
  work("microsoft-365", "Microsoft 365", { keywords: "office word excel" }),
  work("notion", "Notion"),
  work("figma", "Figma"),
  work("github", "GitHub"),
  work("zoom", "Zoom", { fill: true }),
  work("capcut", "CapCut"),
  work("grammarly", "Grammarly"),
  work("duolingo", "Duolingo", { fill: true }),
  work("linkedin", "LinkedIn Premium", { fill: true }),
  work("telegram", "Telegram Premium"),
  work("x", "X Premium", { keywords: "twitter" }),
  work("nordvpn", "NordVPN"),
  work("1password", "1Password"),

  cloud("google-one", "Google One", { keywords: "drive" }),
  cloud("icloud", "iCloud+", { keywords: "apple" }),
  cloud("dropbox", "Dropbox", { fill: true }),

  shop("shopee", "Shopee"),
  shop("tokopedia", "Tokopedia", { keywords: "plus" }),
  shop("lazada", "Lazada"),
  shop("blibli", "Blibli"),
  shop("bukalapak", "Bukalapak"),
  shop("tiktok", "TikTok"),
  shop("google-play", "Google Play", { keywords: "play pass" }),

  life("grab", "Grab", { keywords: "grabunlimited" }),
  life("gojek", "Gojek", { keywords: "goclub plus" }),
  life("traveloka", "Traveloka", { logo: null }),
  life("kai", "KAI"),
  life("strava", "Strava", { keywords: "olahraga" }),

  util("indihome", "IndiHome", { keywords: "wifi" }),
  util("telkomsel", "Telkomsel", { keywords: "pulsa halo" }),
  util("xl", "XL"),
  util("im3", "IM3", { keywords: "indosat" }),
  util("three", "Tri", { keywords: "3" }),
  util("smartfren", "Smartfren"),
  util("byu", "by.U"),
  util("biznet", "Biznet"),
  util("myrepublic", "MyRepublic"),
  util("first-media", "First Media"),
  util("pln", "PLN", { keywords: "listrik" }),
  util("bpjs", "BPJS Kesehatan"),
];

export const CARD_NETWORKS = { visa: "Visa", mastercard: "Mastercard", gpn: "GPN", jcb: "JCB" } as const;
export type CardNetwork = keyof typeof CARD_NETWORKS;

/** Tema pilihan sendiri, menggantikan warna bank. */
export const CARD_THEMES: Record<string, CardTheme & { label: string }> = {
  rose: { label: "Merah muda", ...t("#ffb6c6", "#ff8fab", "dark") },
  peach: { label: "Persik", ...t("#ffd0a8", "#ffab7a", "dark") },
  lemon: { label: "Lemon", ...t("#ffe58a", "#ffcb3d", "dark") },
  mint: { label: "Mint", ...t("#a9efd0", "#6fd9ae", "dark") },
  ice: { label: "Biru muda", ...t("#b9dcff", "#86baff", "dark") },
  lilac: { label: "Lila", ...t("#d9c8ff", "#b89bff", "dark") },
  blue: { label: "Biru", ...t("#2f54eb", "#1a35b0") },
  violet: { label: "Ungu", ...t("#7338ea", "#4b1fc4") },
  magenta: { label: "Magenta", ...t("#c01f83", "#8a1068") },
  navy: { label: "Navy", ...t("#28508f", "#0e2244") },
  graphite: { label: "Grafit", ...t("#4a4d55", "#16181c") },
  emerald: { label: "Zamrud", ...t("#0f6b4d", "#053324") },
  plum: { label: "Plum", ...t("#7a2a6b", "#3a0f33") },
  copper: { label: "Tembaga", ...t("#9a4a1f", "#4a1f0a") },
  sand: { label: "Pasir", ...t("#ead9b8", "#cfb27f", "dark") },
};
/** Nilai card_theme untuk foto milik sendiri. Fotonya ada di tabel card_images. */
export const PHOTO_THEME = "foto";

/** Baris tabel public.brands: logo yang ditambahkan keluarga sendiri. */
export interface CustomBrand { id: string; slug: string; name: string; kind: BrandKind; logo: string | null }

/** Gabungkan bawaan dengan milik keluarga. Slug yang sama = keluarga mengganti logo bawaan. */
export function mergeBrands(custom: CustomBrand[]): Brand[] {
  const own = new Map(custom.map((c) => [c.slug, c]));
  const merged = BUILTIN_BRANDS.map((b) => {
    const c = own.get(b.slug);
    if (!c) return b;
    own.delete(b.slug);
    return { ...b, name: c.name, logo: c.logo ?? b.logo, fill: c.logo ? false : b.fill, custom: true };
  });
  const added = [...own.values()].map<Brand>((c) => ({
    slug: c.slug, name: c.name, kind: c.kind, logo: c.logo, custom: true,
    category: c.kind === "bank" ? "Bank" : c.kind === "wallet" ? "Dompet digital" : "Lainnya",
  }));
  return [...added, ...merged];
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function searchBrands(brands: Brand[], query: string): Brand[] {
  const words = plain(query).split(" ").filter(Boolean);
  if (!words.length) return brands;
  const tight = words.join("");
  return brands.filter((b) => {
    const hay = plain(`${b.name} ${b.slug} ${b.keywords ?? ""}`);
    return words.every((w) => hay.includes(w)) || hay.replace(/ /g, "").includes(tight);
  });
}

/** Tebak merek dari nama bebas, mis. "BCA Ayah" -> bca. Nama terpanjang menang ("BCA Syariah" sebelum "BCA"). */
export function guessBrand(brands: Brand[], name: string, kinds: BrandKind[]): Brand | undefined {
  const hay = ` ${plain(name)} `;
  return brands
    .filter((b) => kinds.includes(b.kind))
    .flatMap((b) => [b.name, b.slug].map((n) => ({ b, key: plain(n) })))
    .filter(({ key }) => key && hay.includes(` ${key} `))
    .sort((x, y) => y.key.length - x.key.length)[0]?.b;
}

export function cardTheme(brand: Brand | undefined, themeKey: string | null | undefined): CardTheme {
  return (themeKey && CARD_THEMES[themeKey]) || brand?.theme || CARD_THEMES.navy;
}
