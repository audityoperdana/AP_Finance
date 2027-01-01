/**
 * Gambar muka kartu. Berkasnya di public/cards (<kunci>.webp dan <kunci>-kecil.webp), semuanya CC0 dari Smithsonian Open Access.
 * Pilihan disimpan di accounts.card_theme, jadi kunci hanya boleh huruf kecil dan tidak boleh sama dengan kunci CARD_THEMES.
 */
export interface CardArt { label: string; by: string }

export const CARD_ART = {
  fuji: { label: "Gunung Fuji", by: "Lilian May Miller" },
  teluk: { label: "Teluk biru", by: "Eleanor Harris" },
  kota: { label: "Sungai kota", by: "Oscar Bluemner" },
  bulan: { label: "Malam purnama", by: "Horatio Walker" },
  padang: { label: "Padang senja", by: "George Catlin" },
  ungu: { label: "Hutan ungu", by: "Charles H. Davis" },
  tebing: { label: "Tebing merah", by: "Thomas Moran" },
  emas: { label: "Langit emas", by: "Sanford R. Gifford" },
  layar: { label: "Kapal layar", by: "William G. Bunce" },
  lembah: { label: "Lembah pegunungan", by: "Albert Bierstadt" },
  awan: { label: "Awan merah", by: "Frederic E. Church" },
  fajar: { label: "Langit fajar", by: "Abbott H. Thayer" },
  bunga: { label: "Ladang bunga", by: "William H. Holmes" },
  kebun: { label: "Kebun warna", by: "H. Lyman Saÿen" },
} satisfies Record<string, CardArt>;
export type CardArtKey = keyof typeof CARD_ART;

/** Nilai card_theme untuk kartu tanpa gambar, memakai warna bank. */
export const PLAIN = "polos";

/** Gambar yang warnanya senada dengan logo. Yang tidak disebut mendapat gambar tetap berdasarkan namanya. */
const BRAND_ART: Record<string, CardArtKey> = {
  bca: "fuji", bri: "teluk", mandiri: "lembah", bni: "bulan", bsi: "padang", jago: "emas", seabank: "tebing", "cimb-niaga": "awan", jenius: "kota", blu: "kota",
  gopay: "kota", ovo: "ungu", dana: "teluk", shopeepay: "tebing", linkaja: "fajar",
};

const UNPAIRED = (Object.keys(CARD_ART) as CardArtKey[]).filter((k) => !Object.values(BRAND_ART).includes(k));
const isArt = (key: string): key is CardArtKey => Object.hasOwn(CARD_ART, key);

/** Gambar untuk sebuah kartu: pilihan sendiri, lalu pasangan bank. null = kartu memakai warna saja. */
export function cardArt(themeKey: string | null | undefined, brandSlug: string | null | undefined, name: string): CardArtKey | null {
  if (themeKey) return isArt(themeKey) ? themeKey : null;
  const own = brandSlug && BRAND_ART[brandSlug];
  if (own) return own;
  let h = 7;
  for (const c of brandSlug || name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return UNPAIRED[h % UNPAIRED.length];
}

export const artUrl = (key: CardArtKey, small = false) => `/cards/${key}${small ? "-kecil" : ""}.webp`;
