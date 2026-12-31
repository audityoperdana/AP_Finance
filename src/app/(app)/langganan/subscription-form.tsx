"use client";

import { useActionState, useEffect, useState } from "react";
import { BrandPicker } from "@/components/brand/brand-picker";
import { Segmented, inlineInputCls } from "@/components/ios";
import { Alert, Button } from "@/components/ui";
import { saveSubscription, type ActionResult } from "@/app/(app)/actions";
import type { Bill } from "@/lib/bills";
import type { Brand, BrandKind } from "@/lib/brands";
import { formatNumber, parseRupiahInput } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Account, type Category } from "@/lib/types";

const row = "flex min-h-[52px] items-center gap-3 px-4";
const labelCls = "w-32 shrink-0 text-[15px]";
const APP_KINDS: BrandKind[] = ["app", "wallet"];

/** nextDate = jadwal berikutnya; untuk langganan baru, tanggal yang sedang dipilih di kalender. */
export function SubscriptionForm({ bill, nextDate, brands, accounts, categories, onDone }: { bill: Bill | null; nextDate: string; brands: Brand[]; accounts: Account[]; categories: Category[]; onDone: (r: ActionResult) => void }) {
  const [state, action, pending] = useActionState(saveSubscription, undefined);
  const [brand, setBrand] = useState(bill?.brand ?? null);
  const [name, setName] = useState(bill?.name ?? "");
  const [autoName, setAutoName] = useState(!bill); // ikuti nama logo sampai diketik sendiri
  const [amount, setAmount] = useState(bill ? formatNumber(bill.amount) : "");
  const [frequency, setFrequency] = useState<Bill["frequency"]>(bill?.frequency ?? "monthly");
  // Kartu kredit boleh (belanja di kartu = utang naik); pinjaman tidak bisa dipakai membayar.
  const sources = accounts.filter((a) => a.kind !== "loan" && (!a.archived_at || a.id === bill?.pay_from_account_id));
  const cats = categories.filter((c) => c.kind === "expense" && (!c.archived_at || c.id === bill?.category_id));
  const guess = cats.find((c) => /langganan/i.test(c.name)) ?? cats.find((c) => /hiburan/i.test(c.name));
  useEffect(() => { if (state?.ok) onDone(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- sekali per hasil

  return (
    <form action={action} className="space-y-4 pt-2">
      {bill && <><input type="hidden" name="id" value={bill.id} /><input type="hidden" name="initial_date" value={nextDate} /><input type="hidden" name="initial_frequency" value={bill.frequency} /></>}
      <input type="hidden" name="frequency" value={frequency} />
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className="px-4"><BrandPicker brands={brands} kinds={APP_KINDS} name="brand" value={brand} label="Aplikasi" onChange={(slug, n) => { setBrand(slug); if (n && autoName) setName(n); }} /></li>
        <li className={row}><label htmlFor="sf-name" className={labelCls}>Nama</label><input id="sf-name" name="name" required maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setAutoName(!e.target.value); }} placeholder="mis. Netflix Keluarga" className={inlineInputCls} /></li>
      </ul>
      <Segmented<Bill["frequency"]> label="Frekuensi" value={frequency} onChange={setFrequency} options={[{ value: "monthly", label: "Setiap bulan" }, { value: "yearly", label: "Setiap tahun" }]} />
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className={row}><label htmlFor="sf-amount" className={labelCls}>{frequency === "yearly" ? "Biaya/tahun" : "Biaya/bulan"}</label><span className="text-ink-2" aria-hidden>Rp</span><input id="sf-amount" name="amount" inputMode="numeric" required value={amount} onChange={(e) => { const n = parseRupiahInput(e.target.value); setAmount(n ? formatNumber(n) : ""); }} placeholder="0" className={`num ${inlineInputCls}`} /></li>
        <li className={row}><label htmlFor="sf-next" className={labelCls}>Tagihan berikutnya</label><input id="sf-next" name="next_date" type="date" required defaultValue={nextDate} className={inlineInputCls} /></li>
        <li className={row}><label htmlFor="sf-from" className={labelCls}>Dibayar dari</label>
          <select id="sf-from" name="pay_from_account_id" defaultValue={bill?.pay_from_account_id ?? ""} className={inlineInputCls}>
            <option value="">Belum ditentukan</option>
            {sources.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>)}
          </select></li>
        <li className={row}><label htmlFor="sf-cat" className={labelCls}>Kategori</label>
          <select id="sf-cat" name="category_id" required defaultValue={bill?.category_id ?? guess?.id ?? ""} className={inlineInputCls}>
            <option value="" disabled>Pilih…</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></li>
        <li className={row}><label htmlFor="sf-notes" className={labelCls}>Catatan</label><input id="sf-notes" name="notes" maxLength={280} defaultValue={bill?.notes ?? ""} placeholder="opsional" className={inlineInputCls} /></li>
      </ul>
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : bill ? "Simpan perubahan" : "Tambah langganan"}</Button>
    </form>
  );
}
