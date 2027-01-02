#!/usr/bin/env node
/**
 * Perbarui pustaka logo bawaan: `npm run logos`.
 *
 * Satu-satunya tempat file logo adalah public/logos/<slug>.svg. Skrip ini mengunduh dua paket npm
 * ke folder sementara dan menyalin hanya logo yang terdaftar di bawah, jadi aplikasi tidak bergantung
 * pada paket itu saat berjalan. File logo tidak diubah.
 *
 * Menambah logo: tambahkan barisnya di sini, jalankan skrip, lalu daftarkan di src/lib/brands.ts.
 * Logo dari sumber lain: cukup taruh filenya di public/logos dan daftarkan.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const OUT = new URL("../public/logos/", import.meta.url).pathname;

// slug di aplikasi -> nama file di idn-finlogos
const FIN = {
  bca: "bca", bri: "bri", mandiri: "mandiri", bni: "bni", btn: "btn", "cimb-niaga": "cimb-niaga", danamon: "danamon", permata: "permata",
  maybank: "maybank", ocbc: "ocbc-nisp", panin: "panin-bank", mega: "mega", bsi: "bsi", jago: "jago", seabank: "seabank", allo: "allo",
  blu: "blu-bca", neobank: "neobank", jenius: "jenius", superbank: "superbank", krom: "krom", saqu: "bank-saqu", uob: "uob-indonesia",
  hsbc: "hsbc", smbc: "bank-smbc-indonesia", muamalat: "muamalat", "bank-jakarta": "bank-jakarta", bjb: "bank-bjb", "bca-syariah": "bca-syariah",
  raya: "bank-raya", aladin: "bank-aladin-syariah", citibank: "citibank",
  gopay: "gopay", ovo: "ovo-alt", dana: "dana", shopeepay: "shopeepay", linkaja: "linkaja", qris: "qris", astrapay: "astrapay", isaku: "isaku",
  doku: "doku", paypal: "paypal", kredivo: "kredivo", akulaku: "akulaku",
  flazz: "bca-flazz", emoney: "mandiri-e-money",
  visa: "visa", mastercard: "mastercard", gpn: "gpn", jcb: "jcb",
  vidio: "vidio", viu: "viu", catchplay: "catchplay", joox: "joox", tokopedia: "tokopedia", lazada: "lazada", maxstream: "maxstream",
  "playstation-plus": "playstation-plus", "google-play": "google-play",
  indihome: "indihome", telkomsel: "telkomsel", xl: "xl", im3: "im3", three: "three", smartfren: "smartfren", byu: "byu", biznet: "biznet",
  myrepublic: "myrepublic", "first-media": "first-media", pln: "pln", bpjs: "bpjs-kesehatan", kai: "kai",
};
// slug di aplikasi -> [modul, varian] di @thesvg/icons
const APP = {
  netflix: ["netflix"], spotify: ["spotify"], youtube: ["youtube"], "youtube-music": ["youtube-music"], "disney-plus": ["disney-plus"],
  "apple-tv": ["apple-tv"], "prime-video": ["prime-video"], "hbo-max": ["hbo-max"], crunchyroll: ["crunchyroll"], bilibili: ["bilibili"],
  "apple-music": ["apple-music"], chatgpt: ["openai-chatgpt"], claude: ["claude"], gemini: ["gemini"], perplexity: ["perplexity"],
  copilot: ["microsoft-copilot"], midjourney: ["midjourney", "light"], cursor: ["cursor", "light"], canva: ["canva"],
  "adobe-cc": ["adobe-creative-cloud"], "microsoft-365": ["microsoft-365-copilot"], "google-one": ["google-one"], icloud: ["icloud"],
  dropbox: ["dropbox"], notion: ["notion"], figma: ["figma"], github: ["github"], zoom: ["zoom"], capcut: ["capcut"], grammarly: ["grammarly"],
  duolingo: ["duolingo-2024"], linkedin: ["linkedin"], telegram: ["telegram"], x: ["x"], tiktok: ["tiktok", "light"], strava: ["strava"],
  xbox: ["xbox"], steam: ["steam"], nintendo: ["nintendo"], nordvpn: ["nordvpn"], "1password": ["1password", "light"],
  grab: ["grab"], gojek: ["gojek"], shopee: ["shopee"], blibli: ["blibli"], bukalapak: ["bukalapak"],
};

const tmp = mkdtempSync(join(tmpdir(), "logos-"));
const unpack = (pkg) => {
  const dir = mkdtempSync(join(tmp, "p-"));
  execFileSync("npm", ["pack", pkg, "--silent", "--ignore-scripts"], { cwd: dir, stdio: "ignore" });
  execFileSync("tar", ["xzf", readdirSync(dir)[0]], { cwd: dir });
  return join(dir, "package");
};
const save = (slug, svg) => {
  if (!svg?.includes("<svg") || /<script|\son\w+=/i.test(svg)) throw new Error(`SVG tidak valid: ${slug}`);
  writeFileSync(join(OUT, `${slug}.svg`), svg.trim() + "\n");
};
try {
  const fin = unpack("idn-finlogos@2.6.0");
  for (const [slug, file] of Object.entries(FIN)) save(slug, readFileSync(join(fin, "dist/icons", `${file}.svg`), "utf8"));
  const app = unpack("@thesvg/icons@4.1.11");
  for (const [slug, [mod, variant = "default"]] of Object.entries(APP)) {
    const m = await import(pathToFileURL(join(app, "dist", `${mod}.js`)).href);
    save(slug, (m.variants ?? m.default.variants)[variant]);
  }
  console.log(`${Object.keys(FIN).length + Object.keys(APP).length} logo disimpan di public/logos`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
