"use client";

import { useRef, useState, type ReactNode } from "react";
import { ImagePlus } from "lucide-react";
import { inlineInputCls } from "@/components/ios";
import { BrandPicker } from "@/components/brand/brand-picker";
import { CARD_NETWORKS, CARD_THEMES, PHOTO_THEME, cardTheme, type Brand, type BrandKind, type CardNetwork } from "@/lib/brands";
import type { CardNumber } from "@/lib/card-crypto";
import type { AccountKind } from "@/lib/types";
import { BankCard } from "./bank-card";

export interface CardDraft { brand: string | null; last4: string; card_network: CardNetwork | ""; card_theme: string; /** Alamat foto lama, atau data URL foto yang baru dipilih */ photo?: string | null }
export const emptyCard: CardDraft = { brand: null, last4: "", card_network: "", card_theme: "" };

/** Potong ke rasio kartu dan perkecil di perangkat, jadi foto aslinya tidak pernah dikirim (data lokasi ikut hilang). */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const w = 760, h = 479;
  const k = Math.max(w / img.width, h / img.height);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
  img.close();
  for (const q of [0.84, 0.7, 0.5]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length < 380_000) return url;
  }
  throw new Error("terlalu besar");
}

const WALLET_FIRST: BrandKind[] = ["wallet", "bank"];
const BANK_FIRST: BrandKind[] = ["bank", "wallet"];

/** Isian tampilan kartu dengan pratinjau langsung. Dipakai saat menambah akun dan saat mengubah kartu. */
export function CardFields({ brands, kind, name, value, onChange, onBrandName, edit }: { brands: Brand[]; kind: AccountKind; name: string; value: CardDraft; onChange: (v: CardDraft) => void; onBrandName?: (name: string) => void; /** Mode edit: latar lebih dulu, lalu nomor kartu, lalu sisanya. locked = 4 digit terakhir ikut nomor lengkap */ edit?: { full: CardNumber | null; number: ReactNode; locked: boolean } }) {
  const set = (patch: Partial<CardDraft>) => onChange({ ...value, ...patch });
  const brand = brands.find((b) => b.slug === value.brand);
  const own = cardTheme(brand, null);
  const picker = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState(false);
  const isPhoto = value.card_theme === PHOTO_THEME;
  const background = (
        <li className="py-3">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-[15px]">{edit ? "Latar kartu" : "Warna atau foto"}</legend>
            <input type="hidden" name="card_theme" value={value.card_theme} />
            {isPhoto && value.photo?.startsWith("data:") && <input type="hidden" name="photo" value={value.photo} />}
            <input
              ref={picker} type="file" accept="image/*" className="hidden" aria-label="Pilih foto kartu"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try { set({ card_theme: PHOTO_THEME, photo: await shrink(file) }); setPhotoError(false); } catch { setPhotoError(true); }
              }}
            />
            <div className="-mx-1 flex flex-wrap gap-1">
              <button type="button" aria-pressed={isPhoto} onClick={() => (value.photo && !isPhoto ? set({ card_theme: PHOTO_THEME }) : picker.current?.click())} className="flex h-11 items-center gap-2 rounded-[10px] bg-ink/[.07] px-3 text-sm font-semibold aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-brand"><ImagePlus size={18} aria-hidden />{isPhoto ? "Ganti foto" : "Foto sendiri"}</button>
              {[["", { ...own, label: "Warna bank" }] as const, ...Object.entries(CARD_THEMES)].map(([key, th]) => (
                <button key={key} type="button" aria-pressed={value.card_theme === key} aria-label={th.label} title={th.label} onClick={() => set({ card_theme: key })} className="grid size-11 place-items-center rounded-[10px] aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-brand">
                  <span className="size-8 rounded-[7px] ring-1 ring-black/15" style={{ background: `linear-gradient(135deg, ${th.from}, ${th.to})` }} />
                </button>
              ))}
            </div>
            {photoError && <p role="alert" className="mt-2 text-sm text-neg">Foto ini tidak bisa dibaca. Coba foto lain.</p>}
          </fieldset>
        </li>
  );
  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-[300px]">
        <BankCard account={{ name: name || "Nama akun", kind, brand: value.brand, last4: value.last4.length === 4 ? value.last4 : null, card_network: value.card_network || null, card_theme: value.card_theme || null, photo: isPhoto ? value.photo : null }} brand={brand} full={edit?.full} />
      </div>
      {edit && <ul className="overflow-hidden rounded-[14px] bg-white px-4">{background}</ul>}
      {edit?.number}
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10 [&>li]:px-4">
        <li>
          <BrandPicker brands={brands} kinds={kind === "e_wallet" ? WALLET_FIRST : BANK_FIRST} name="brand" value={value.brand} label={kind === "e_wallet" ? "Dompet digital" : "Bank"} onChange={(slug, n) => { set({ brand: slug }); if (n) onBrandName?.(n); }} />
        </li>
        {!edit?.locked && (
          <li className="flex min-h-[52px] items-center gap-3">
            <label htmlFor="cf-last4" className="w-36 shrink-0 text-[15px]">4 digit terakhir</label>
            <input id="cf-last4" name="last4" inputMode="numeric" autoComplete="off" pattern="\d{4}" title="Tepat 4 angka" placeholder="opsional" value={value.last4} onChange={(e) => set({ last4: e.target.value.replace(/\D/g, "").slice(-4) })} className={`num ${inlineInputCls}`} />
          </li>
        )}
        {kind !== "e_wallet" && (
          <li className="flex min-h-[52px] items-center gap-3">
            <label htmlFor="cf-net" className="w-36 shrink-0 text-[15px]">Jaringan kartu</label>
            <select id="cf-net" name="card_network" value={value.card_network} onChange={(e) => set({ card_network: e.target.value as CardNetwork | "" })} className={inlineInputCls}>
              <option value="">Tidak ditampilkan</option>
              {Object.entries(CARD_NETWORKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </li>
        )}
        {!edit && background}
      </ul>
      {edit?.locked && <input type="hidden" name="last4" value={value.last4} />}
      {!edit && <p className="px-4 text-xs text-ink-2">Di sini cukup 4 digit terakhir. Nomor lengkap dan CVV diisi nanti lewat Edit kartu dan disimpan terkunci. Jangan pernah memasukkan PIN.</p>}
    </div>
  );
}
