"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Sheet } from "@/components/ios";
import { BRAND_CATEGORIES, searchBrands, type Brand, type BrandKind } from "@/lib/brands";
import { BrandLogo } from "./brand-logo";
import { CustomBrandForm } from "./custom-brand-form";

/** Daftar logo yang bisa dicari, dikelompokkan per kategori. */
export function BrandGrid({ brands, selected, onPick }: { brands: Brand[]; selected?: string | null; onPick: (b: Brand) => void }) {
  return (
    <div className="space-y-5">
      {BRAND_CATEGORIES.map((cat) => {
        const list = brands.filter((b) => b.category === cat);
        if (!list.length) return null;
        return (
          <section key={cat}>
            <h3 className="mb-2 px-1 text-[13px] font-medium text-ink-2">{cat}</h3>
            <ul className="grid grid-cols-4 gap-x-1 gap-y-2">
              {list.map((b) => (
                <li key={b.slug}>
                  <button type="button" aria-pressed={selected === b.slug} onClick={() => onPick(b)} className="flex w-full flex-col items-center gap-1.5 rounded-[13px] px-0.5 py-2 text-center text-[11px] font-medium leading-tight text-ink hover:bg-brand-soft aria-pressed:bg-brand-soft aria-pressed:text-brand">
                    <BrandLogo brand={b} size={52} />
                    <span className="line-clamp-2 min-h-[2.5em] w-full">{b.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function BrandSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="field-icon">
      <Search size={18} aria-hidden />
      <input type="search" className="field" aria-label="Cari logo" placeholder="Cari bank atau aplikasi" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
    </div>
  );
}

/** Baris formulir untuk memilih logo. Nilainya ikut terkirim sebagai input tersembunyi `name`. */
export function BrandPicker({ brands, kinds, name, value, onChange, label }: { brands: Brand[]; kinds: BrandKind[]; name: string; value: string | null; onChange: (slug: string | null, brandName: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const pool = useMemo(() => brands.filter((b) => kinds.includes(b.kind)), [brands, kinds]);
  const found = useMemo(() => searchBrands(pool, query), [pool, query]);
  const current = brands.find((b) => b.slug === value);
  const close = () => { setOpen(false); setAdding(false); setQuery(""); };
  const pick = (slug: string | null, brandName: string) => { onChange(slug, brandName); close(); };

  return (
    <>
      <input type="hidden" name={name} value={value ?? ""} />
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="flex min-h-[60px] w-full items-center gap-3 text-left">
        <BrandLogo brand={current} name={value ?? ""} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-ink-2">{label}</span>
          <span className="block truncate text-[15px] font-medium text-ink">{current?.name ?? (value ? "Logo baru" : "Pilih logo")}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-ink-2" aria-hidden />
      </button>
      <Sheet open={open} onClose={close} title={adding ? "Tambah logo sendiri" : label}>
        {open && (adding ? (
          <CustomBrandForm kinds={kinds} initialName={query} onSaved={pick} />
        ) : (
          <div className="space-y-4 pt-1">
            <BrandSearch value={query} onChange={setQuery} />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-brand-soft px-4 text-sm font-semibold text-brand">
                <Plus size={18} aria-hidden /> Tambah sendiri
              </button>
              {value && <button type="button" onClick={() => pick(null, "")} className="min-h-11 rounded-[10px] px-4 text-sm font-semibold text-ink-2 hover:bg-ink/5">Tanpa logo</button>}
            </div>
            {found.length ? <BrandGrid brands={found} selected={value} onPick={(b) => pick(b.slug, b.name)} /> : <p className="px-1 text-sm text-ink-2">“{query}” belum ada di pustaka. Tekan Tambah sendiri untuk memasukkannya.</p>}
          </div>
        ))}
      </Sheet>
    </>
  );
}
