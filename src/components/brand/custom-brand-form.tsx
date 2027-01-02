"use client";

import { useId, useState, useTransition } from "react";
import { ImagePlus } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { inlineInputCls } from "@/components/ios";
import { saveBrand } from "@/app/(app)/actions";
import type { Brand, BrandKind } from "@/lib/brands";
import { BrandLogo } from "./brand-logo";

const MAX_CHARS = 90_000; // sama dengan batas di database

/** Perkecil di perangkat: hemat kuota, dan SVG berubah jadi gambar biasa sehingga tidak bisa membawa skrip. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 320, h = img.naturalHeight || 320;
    for (const [side, type] of [[192, "image/webp"], [128, "image/webp"], [128, "image/jpeg"]] as const) {
      const k = side / Math.max(w, h);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * k));
      canvas.height = Math.max(1, Math.round(h * k));
      const ctx = canvas.getContext("2d")!;
      if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL(type, 0.9);
      if (data.length <= MAX_CHARS) return data;
    }
    throw new Error();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Tambah bank/aplikasi sendiri, atau ganti logo yang sudah ada. Bukan <form>, karena bisa dipakai di dalam formulir lain. */
export function CustomBrandForm({ replace, kinds, initialName = "", onSaved }: { replace?: Brand; kinds: BrandKind[]; initialName?: string; onSaved: (slug: string, name: string) => void }) {
  const id = useId();
  const [name, setName] = useState(replace?.name ?? initialName);
  const [kind, setKind] = useState<BrandKind>(replace?.kind ?? kinds[0]);
  const [logo, setLogo] = useState<string | null>(replace?.logo?.startsWith("data:") ? replace.logo : null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const preview = { slug: "", name, kind, category: "Lainnya" as const, logo: logo ?? replace?.logo ?? null };

  const save = () => {
    const fd = new FormData();
    fd.set("slug", replace?.slug ?? "");
    fd.set("name", name);
    fd.set("kind", kind);
    fd.set("logo", logo ?? "");
    start(async () => {
      const res = await saveBrand(undefined, fd);
      if (res?.ok && res.savedId) onSaved(res.savedId, name.trim());
      else setError(res?.error ?? "Gagal menyimpan logo.");
    });
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center gap-4 px-1">
        <BrandLogo brand={preview} size={64} />
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-brand-soft px-4 text-sm font-semibold text-brand focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-[#ffd166]">
          <ImagePlus size={18} aria-hidden /> {logo ? "Ganti gambar" : "Pilih gambar logo"}
          <input
            type="file" accept="image/*" className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setError(null);
              try { setLogo(await shrink(f)); } catch { setError("Gambar tidak bisa dibaca. Coba file PNG, JPG, atau SVG lain."); }
            }}
          />
        </label>
      </div>
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className="flex min-h-[52px] items-center gap-3 px-4">
          <label htmlFor={`${id}-n`} className="w-20 shrink-0 text-[15px]">Nama</label>
          <input id={`${id}-n`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} className={inlineInputCls} />
        </li>
        {!replace && kinds.length > 1 && (
          <li className="flex min-h-[52px] items-center gap-3 px-4">
            <label htmlFor={`${id}-k`} className="w-20 shrink-0 text-[15px]">Jenis</label>
            <select id={`${id}-k`} value={kind} onChange={(e) => setKind(e.target.value as BrandKind)} className={inlineInputCls}>
              {kinds.map((k) => <option key={k} value={k}>{{ bank: "Bank", wallet: "Dompet digital", app: "Aplikasi" }[k]}</option>)}
            </select>
          </li>
        )}
      </ul>
      <p className="px-4 text-xs text-ink-2">Pakai logo resmi dari situs bank atau aplikasinya. Tanpa gambar, huruf awal namanya yang tampil.</p>
      {error && <Alert tone="neg">{error}</Alert>}
      <Button type="button" className="w-full" disabled={pending || !name.trim()} onClick={save}>{pending ? "Menyimpan…" : "Simpan logo"}</Button>
    </div>
  );
}
