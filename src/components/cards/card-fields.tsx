"use client";

import { inlineInputCls } from "@/components/ios";
import { BrandPicker } from "@/components/brand/brand-picker";
import { CARD_NETWORKS, CARD_THEMES, cardTheme, type Brand, type BrandKind, type CardNetwork } from "@/lib/brands";
import { CARD_ART, PLAIN, artUrl, cardArt, type CardArtKey } from "@/lib/card-art";
import type { AccountKind } from "@/lib/types";
import { BankCard } from "./bank-card";

export interface CardDraft { brand: string | null; last4: string; card_network: CardNetwork | ""; card_theme: string }
export const emptyCard: CardDraft = { brand: null, last4: "", card_network: "", card_theme: "" };

const WALLET_FIRST: BrandKind[] = ["wallet", "bank"];
const BANK_FIRST: BrandKind[] = ["bank", "wallet"];

/** Isian tampilan kartu dengan pratinjau langsung. Dipakai saat menambah akun dan saat mengubah kartu. */
export function CardFields({ brands, kind, name, value, onChange, onBrandName }: { brands: Brand[]; kind: AccountKind; name: string; value: CardDraft; onChange: (v: CardDraft) => void; onBrandName?: (name: string) => void }) {
  const set = (patch: Partial<CardDraft>) => onChange({ ...value, ...patch });
  const brand = brands.find((b) => b.slug === value.brand);
  const own = cardTheme(brand, null);
  const art = cardArt(value.card_theme, value.brand, name);
  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-[300px]">
        <BankCard account={{ name: name || "Nama akun", kind, brand: value.brand, last4: value.last4.length === 4 ? value.last4 : null, card_network: value.card_network || null, card_theme: value.card_theme || null }} brand={brand} />
      </div>
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10 [&>li]:px-4">
        <li>
          <BrandPicker brands={brands} kinds={kind === "e_wallet" ? WALLET_FIRST : BANK_FIRST} name="brand" value={value.brand} label={kind === "e_wallet" ? "Dompet digital" : "Bank"} onChange={(slug, n) => { set({ brand: slug }); if (n) onBrandName?.(n); }} />
        </li>
        <li className="flex min-h-[52px] items-center gap-3">
          <label htmlFor="cf-last4" className="w-36 shrink-0 text-[15px]">4 digit terakhir</label>
          <input id="cf-last4" name="last4" inputMode="numeric" autoComplete="off" pattern="\d{4}" title="Tepat 4 angka" placeholder="opsional" value={value.last4} onChange={(e) => set({ last4: e.target.value.replace(/\D/g, "").slice(-4) })} className={`num ${inlineInputCls}`} />
        </li>
        {kind !== "e_wallet" && (
          <li className="flex min-h-[52px] items-center gap-3">
            <label htmlFor="cf-net" className="w-36 shrink-0 text-[15px]">Jaringan kartu</label>
            <select id="cf-net" name="card_network" value={value.card_network} onChange={(e) => set({ card_network: e.target.value as CardNetwork | "" })} className={inlineInputCls}>
              <option value="">Tidak ditampilkan</option>
              {Object.entries(CARD_NETWORKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </li>
        )}
        <li className="py-3">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-[15px]">Gambar kartu</legend>
            <input type="hidden" name="card_theme" value={value.card_theme} />
            <div className="-mx-4 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
              {(Object.keys(CARD_ART) as CardArtKey[]).map((key) => (
                <button key={key} type="button" aria-pressed={art === key} aria-label={`${CARD_ART[key].label}, karya ${CARD_ART[key].by}`} onClick={() => set({ card_theme: key })} className="shrink-0 rounded-[13px] p-1 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-brand">
                  <span className="block h-[50px] w-[79px] rounded-[9px] ring-1 ring-black/15" style={{ background: `url(${artUrl(key, true)}) center / cover` }} />
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-ink-2">{art ? `${CARD_ART[art].label}, karya ${CARD_ART[art].by}` : "Tanpa gambar"}</p>
            <p className="mb-1 mt-4 text-[15px]" id="cf-plain">Atau warna polos</p>
            <div role="group" aria-labelledby="cf-plain" className="flex flex-wrap gap-1">
              {[[PLAIN, { ...own, label: "Warna bank" }] as const, ...Object.entries(CARD_THEMES)].map(([key, th]) => (
                <button key={key} type="button" aria-pressed={value.card_theme === key} aria-label={th.label} title={th.label} onClick={() => set({ card_theme: key })} className="grid size-11 place-items-center rounded-full aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-brand">
                  <span className="size-8 rounded-full ring-1 ring-black/15" style={{ background: `linear-gradient(135deg, ${th.from}, ${th.to})` }} />
                </button>
              ))}
            </div>
          </fieldset>
        </li>
      </ul>
      <p className="px-4 text-xs text-ink-2">Cukup 4 digit terakhir. Jangan pernah memasukkan nomor lengkap, PIN, atau CVV.</p>
    </div>
  );
}
