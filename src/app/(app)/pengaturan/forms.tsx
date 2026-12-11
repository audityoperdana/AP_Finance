"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Alert, Button, Input, Label, Select } from "@/components/ui";
import { createCategory, saveAccount, setAccountArchived, setCategoryArchived, updateDisplayName, type ActionResult } from "@/app/(app)/actions";
import { formatNumber, parseRupiahInput, todayJakarta } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type AccountKind, type Member } from "@/lib/types";

function Feedback({ state, okText }: { state: ActionResult; okText: string }) {
  if (state?.error) return <Alert tone="neg">{state.error}</Alert>;
  if (state?.ok) return <Alert tone="pos">{okText}</Alert>;
  return null;
}

export function AccountForm({ members }: { members: Member[] }) {
  const [state, action, pending] = useActionState(saveAccount, undefined);
  const [kind, setKind] = useState<AccountKind>("bank");
  const [opening, setOpening] = useState("");
  const [limit, setLimit] = useState("");
  const liability = kind === "credit_card" || kind === "loan";
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      setOpening("");
      setLimit("");
    }
  }, [state]);
  return (
    <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor="acc-name">Nama akun</Label>
        <Input id="acc-name" name="name" required maxLength={60} placeholder="mis. BCA Ayah, Dompet, Kartu Kredit Mandiri" />
      </div>
      <div>
        <Label htmlFor="acc-kind">Jenis</Label>
        <Select id="acc-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
          {Object.entries(ACCOUNT_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>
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
      <div className="sm:col-span-2 space-y-2">
        <Feedback state={state} okText="Akun ditambahkan." />
        <Button type="submit" disabled={pending}>{pending ? "Menyimpan…" : "Tambah akun"}</Button>
      </div>
    </form>
  );
}

export function ArchiveButton({ id, archived, kind }: { id: string; archived: boolean; kind: "account" | "category" }) {
  const [state, action, pending] = useActionState(kind === "account" ? setAccountArchived : setCategoryArchived, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="archive" value={archived ? "0" : "1"} />
      <button className="min-h-9 rounded-lg px-2 text-xs font-semibold text-brand hover:bg-brand-soft disabled:opacity-60" disabled={pending}>
        {archived ? "Aktifkan" : "Arsipkan"}
      </button>
      {state?.error && <span className="text-xs text-neg" role="alert">{state.error}</span>}
    </form>
  );
}

export function CategoryForm({ groups }: { groups: { income: string[]; expense: string[] } }) {
  const [state, action, pending] = useActionState(createCategory, undefined);
  const [kind, setKind] = useState<"income" | "expense">("expense");
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4">
      <div>
        <Label htmlFor="cat-kind">Jenis</Label>
        <Select id="cat-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as "income" | "expense")}>
          <option value="expense">Pengeluaran</option>
          <option value="income">Pemasukan</option>
        </Select>
      </div>
      <div>
        <Label htmlFor="cat-group">Kelompok</Label>
        <Input id="cat-group" name="group_name" list="cat-groups" required defaultValue={kind === "income" ? "Pemasukan" : "Rumah Tangga"} key={kind} maxLength={60} />
        <datalist id="cat-groups">{groups[kind].map((g) => <option key={g} value={g} />)}</datalist>
      </div>
      <div>
        <Label htmlFor="cat-name">Nama kategori</Label>
        <Input id="cat-name" name="name" required maxLength={60} placeholder="mis. Arisan" />
      </div>
      <div className="flex items-end">
        <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Tambah"}</Button>
      </div>
      <div className="sm:col-span-4"><Feedback state={state} okText="Kategori ditambahkan." /></div>
    </form>
  );
}

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, action, pending] = useActionState(updateDisplayName, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <Label htmlFor="display_name">Nama panggilan</Label>
        <Input id="display_name" name="display_name" defaultValue={displayName} required maxLength={60} />
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>Simpan</Button>
      <div className="w-full"><Feedback state={state} okText="Nama diperbarui." /></div>
    </form>
  );
}
