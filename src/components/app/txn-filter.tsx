"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui";

/** Pencarian satu baris; saringan lain terbuka lewat tombol di sebelahnya. */
export function TxnFilter({ q, active, type, basePath, children }: { q: string; active: number; type?: string; basePath: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <form role="search" aria-label="Cari dan saring transaksi" action={basePath}>
      {type && <input type="hidden" name="type" value={type} />}
      <div className="flex gap-2">
        <div className="field-icon min-w-0 flex-1">
          <Search size={18} aria-hidden />
          <label htmlFor="q" className="sr-only">Cari transaksi</label>
          <input id="q" name="q" type="search" enterKeyHint="search" defaultValue={q} placeholder="Catatan, kategori, nominal" className="field" />
        </div>
        <button type="button" aria-expanded={open} aria-controls="saringan" aria-label={active ? `Saringan, ${active} dipakai` : "Saringan"} onClick={() => setOpen(!open)} className={clsx("press relative grid size-12 shrink-0 place-items-center rounded-[11px]", open || active ? "bg-brand text-white" : "glass-dark")}>
          <SlidersHorizontal size={20} aria-hidden />
          {active > 0 && <span aria-hidden className="num absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#fff] px-1 text-[11px] font-bold text-[#121216]">{active}</span>}
        </button>
      </div>
      <div id="saringan" hidden={!open} className="glass mt-2 rounded-[16px] p-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{children}</div>
        <div className="mt-4 flex gap-2">
          <Button type="submit" className="flex-1">Terapkan</Button>
          <Link href={basePath} className="press glass-bar inline-flex min-h-12 items-center rounded-[11px] px-6 text-[15px] font-semibold">Hapus</Link>
        </div>
      </div>
    </form>
  );
}
