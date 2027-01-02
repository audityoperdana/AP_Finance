"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Alert, Button, Input, Label, Select } from "@/components/ui";
import { inlineInputCls } from "@/components/ios";
import { saveAccount, updateDisplayName, type ActionResult } from "@/app/(app)/actions";
import { CardFields, emptyCard } from "@/components/cards/card-fields";
import { guessBrand, type Brand } from "@/lib/brands";
import { formatNumber, parseRupiahInput, todayJakarta } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, isCardKind, type AccountKind, type Member } from "@/lib/types";

function Feedback({ state, okText }: { state: ActionResult; okText: string }) {
  if (state?.error) return <Alert tone="neg">{state.error}</Alert>;
  if (state?.ok) return <Alert tone="pos">{okText}</Alert>;
  return null;
}

export function AccountForm({ members, brands, onSaved }: { members: Member[]; brands: Brand[]; onSaved?: (message?: string) => void }) {
  const [state, action, pending] = useActionState(saveAccount, undefined);
  const [kind, setKind] = useState<AccountKind>("bank");
  const [opening, setOpening] = useState("");
  const [limit, setLimit] = useState("");
  const [name, setName] = useState("");
  const [card, setCard] = useState(emptyCard);
  const [touchedBrand, setTouchedBrand] = useState(false);
  // Nama akun "BCA Ayah" langsung memunculkan kartu BCA, kecuali logonya sudah dipilih sendiri.
  const cardValue = touchedBrand ? card : { ...card, brand: guessBrand(brands, name, ["bank", "wallet"])?.slug ?? null };
  const liability = kind === "credit_card" || kind === "loan";
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      setOpening("");
      setLimit("");
      setName("");
      setCard(emptyCard);
      setTouchedBrand(false);
      onSaved?.(state.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={formRef} action={action} className="grid gap-3">
      <div>
        <Label htmlFor="acc-name">Nama akun</Label>
        <Input id="acc-name" name="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. BCA Ayah, Dompet, Kartu Kredit Mandiri" />
      </div>
      <div>
        <Label htmlFor="acc-kind">Jenis</Label>
        <Select id="acc-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
          {Object.entries(ACCOUNT_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>
      {isCardKind(kind) && (
        <CardFields
          brands={brands} kind={kind} name={name} value={cardValue}
          onChange={(v) => { if (v.brand !== cardValue.brand) setTouchedBrand(true); setCard(v); }}
          onBrandName={(n) => { if (!name) setName(n); }}
        />
      )}
      <div>
        <Label htmlFor="acc-open">{liability ? "Sisa utang saat ini" : "Saldo awal"}</Label>
        <Input id="acc-open" name="opening_balance" inputMode="numeric" className="num" value={opening} onChange={(e) => { const n = parseRupiahInput(e.target.value); setOpening(n ? formatNumber(n) : ""); }} placeholder="0" />
        <p className="mt-1 text-xs text-ink-2">{liability ? "Isi jumlah yang masih harus dibayar. Dicatat sebagai utang, bukan saldo." : "Saldo nyata di akun ini pada tanggal di samping."}</p>
      </div>
      <div>
        <Label htmlFor="acc-date">Per tanggal</Label>
        <Input id="acc-date" name="opening_date" type="date" defaultValue={todayJakarta()} required />
      </div>
      {kind === "credit_card" && (
        <div>
          <Label htmlFor="acc-limit" hint="(opsional)">Limit kartu</Label>
          <Input id="acc-limit" name="credit_limit" inputMode="numeric" className="num" value={limit} onChange={(e) => { const n = parseRupiahInput(e.target.value); setLimit(n ? formatNumber(n) : ""); }} />
        </div>
      )}
      <div>
        <Label htmlFor="acc-owner">Pemilik</Label>
        <Select id="acc-owner" name="owner_user_id" defaultValue="">
          <option value="">Bersama</option>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
        </Select>
      </div>
      <div className="space-y-2">
        <Feedback state={state} okText="Akun ditambahkan." />
        <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Tambah akun"}</Button>
      </div>
    </form>
  );
}

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, action, pending] = useActionState(updateDisplayName, undefined);
  return (
    <form action={action} className="space-y-2">
      <ul className="glass overflow-hidden rounded-[20px]">
        <li className="flex min-h-[52px] items-center gap-3 pl-4 pr-2">
          <label htmlFor="display_name" className="w-32 shrink-0 text-[15px] text-ink">Nama panggilan</label>
          <input id="display_name" name="display_name" defaultValue={displayName} required maxLength={60} className={inlineInputCls} />
          <button type="submit" disabled={pending} className="min-h-11 shrink-0 rounded-[10px] px-3 text-[15px] font-semibold text-brand hover:bg-brand-soft disabled:opacity-60">{pending ? "…" : "Simpan"}</button>
        </li>
      </ul>
      <Feedback state={state} okText="Nama diperbarui." />
    </form>
  );
}
