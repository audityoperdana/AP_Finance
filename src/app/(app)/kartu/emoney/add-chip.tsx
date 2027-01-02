"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { ListSection, RowContent } from "@/components/ios";
import { Alert } from "@/components/ui";
import type { Brand } from "@/lib/brands";
import { CHIP_CARDS, type ChipBrand } from "@/lib/emoney";
import { useSave } from "@/lib/use-save";
import { addChipCard } from "../emoney-actions";

export function AddChip({ brands, first }: { brands: Brand[]; first: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSave();
  const add = (brand: ChipBrand) => start(async () => {
    setError(null);
    try {
      const res = await addChipCard(brand);
      if (res.ok) router.push(`/kartu/emoney?akun=${res.id}`); else setError(res.error);
    } catch { setError("Kartu belum ditambahkan. Cek sambungan internet, lalu coba lagi."); }
  });
  return (
    <div className="space-y-3">
      <ListSection onNavy title={first ? "Kartu apa yang Anda punya?" : "Tambah kartu"} footer="Saldo dan riwayatnya diisi setelah ini. Nama kartunya bisa diganti di Beranda.">
        {(Object.keys(CHIP_CARDS) as ChipBrand[]).map((b) => (
          <li key={b}><button type="button" disabled={pending} onClick={() => add(b)} className="block w-full text-left hover:bg-ink/5 disabled:opacity-60"><RowContent icon={<BrandLogo brand={brands.find((x) => x.slug === b)} name={CHIP_CARDS[b]} size={38} />} title={CHIP_CARDS[b]} value={<Plus size={19} aria-hidden />} /></button></li>
        ))}
      </ListSection>
      <div aria-live="polite">{error && <Alert tone="neg">{error}</Alert>}</div>
    </div>
  );
}
