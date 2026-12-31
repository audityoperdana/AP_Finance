"use client";

import { inlineInputCls } from "@/components/ios";
import { BrandPicker } from "@/components/brand/brand-picker";
import { CARD_NETWORKS, CARD_THEMES, cardTheme, type Brand, type BrandKind, type CardNetwork } from "@/lib/brands";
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
          <fieldset>
            <legend className="mb-2 text-[15px]">Warna kartu</legend>
            <input type="hidden" name="card_theme" value={value.card_theme} />
            <div className="flex flex-wrap gap-1">
              {[["", { ...own, label: "Warna bank" }] as const, ...Object.entries(CARD_THEMES)].map(([key, th]) => (
                <button key={key || "bank"} type="button" aria-pressed={value.card_theme === key} aria-label={th.label} title={th.label} onClick={() => set({ card_theme: key })} className="grid size-11 place-items-center rounded-full aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-brand">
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
