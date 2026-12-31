"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { BrandGrid, BrandSearch } from "@/components/brand/brand-picker";
import { CustomBrandForm } from "@/components/brand/custom-brand-form";
import { Sheet } from "@/components/ios";
import { Alert, Button, Card } from "@/components/ui";
import { deleteBrand, type ActionResult } from "@/app/(app)/actions";
import { BUILTIN_BRANDS, searchBrands, type Brand, type BrandKind } from "@/lib/brands";

const ALL_KINDS: BrandKind[] = ["app", "bank", "wallet"];

export function LogoLibrary({ brands, isAdmin }: { brands: Brand[]; isAdmin: boolean }) {
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState<Brand | "new" | null>(null);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [pending, start] = useTransition();
  const found = searchBrands(brands, query);
  const saved = (_: string, name: string) => { setEdit(null); setNotice({ ok: true, message: `Logo ${name} disimpan.` }); };
  const current = edit && edit !== "new" ? edit : null;
  const builtin = current && BUILTIN_BRANDS.some((b) => b.slug === current.slug);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {notice && <Alert tone={notice.error ? "neg" : "pos"}>{notice.error ?? notice.message}</Alert>}
      <Card className="space-y-4">
        <BrandSearch value={query} onChange={setQuery} />
        {isAdmin && <Button type="button" className="w-full" onClick={() => setEdit("new")}><Plus size={18} aria-hidden /> Tambah logo</Button>}
        {found.length ? <BrandGrid brands={found} onPick={(b) => isAdmin && setEdit(b)} /> : <p className="text-sm text-ink-2">“{query}” belum ada di pustaka.</p>}
      </Card>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={current ? `Ganti logo ${current.name}` : "Tambah logo"}>
        {edit && (
          <div className="space-y-4">
            <CustomBrandForm key={current?.slug ?? "new"} replace={current ?? undefined} kinds={ALL_KINDS} initialName={query} onSaved={saved} />
            {current?.custom && (
              <Button type="button" variant="danger" className="w-full" disabled={pending} onClick={() => start(async () => { const fd = new FormData(); fd.set("slug", current.slug); setNotice(await deleteBrand(undefined, fd)); setEdit(null); })}>
                {builtin ? "Kembalikan logo bawaan" : "Hapus dari pustaka"}
              </Button>
            )}
          </div>
        )}
      </Sheet>
      <p className="px-4 text-xs text-on-canvas">Semua logo adalah merek dagang pemiliknya dan dipakai hanya sebagai penanda akun serta langganan keluarga Anda.</p>
    </div>
  );
}
