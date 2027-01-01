"use client";

import { useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { IconTile, InlineField, ListGroup, RowContent, Segmented, Sheet, inlineInputCls } from "@/components/ios";
import { Alert, Button } from "@/components/ui";
import { formatDate, rupiah } from "@/lib/format";
import type { TxnType } from "@/lib/types";
import { confirmNotifs, dismissNotif, resolveNotif } from "@/app/(app)/actions";

export interface InboxItem {
  id: string; source: string; body: string | null; type: "income" | "expense"; amount: number; occurred_on: string;
  description: string | null; account_id: string | null; category_id: string | null; reason: "account" | "transfer" | "amount" | "duplicate" | "confirm";
}
type Option = { id: string; name: string };
type Cat = Option & { kind: "income" | "expense" };

const REASON: Record<InboxItem["reason"], { short: string; long: string }> = {
  account: { short: "Akun belum dikenal", long: "Pilih akunnya sekali. Notifikasi berikutnya dari aplikasi ini langsung tercatat." },
  transfer: { short: "Mungkin pindah dana", long: "Kalau uangnya pindah antar akun sendiri, simpan sebagai Transfer supaya tidak terhitung pengeluaran." },
  amount: { short: "Ada beberapa nominal", long: "Notifikasi ini memuat lebih dari satu nominal. Kalau nominalnya salah, abaikan lalu catat manual." },
  duplicate: { short: "Mungkin sudah dicatat", long: "Sudah ada transaksi atau notifikasi lain dengan nominal dan tanggal yang sama. Kalau itu transaksi yang sama, pilih Abaikan." },
  confirm: { short: "Menunggu konfirmasi", long: "Kalau sudah sesuai, tekan Catat." },
};

export function InboxList({ items, accounts, categories, initialId = null }: { items: InboxItem[]; accounts: Option[]; categories: Cat[]; initialId?: string | null }) {
  const [openId, setOpenId] = useState<string | null>(initialId);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ready = items.filter((i) => i.reason === "confirm");
  const confirm = (ids: string[]) => start(async () => setError((await confirmNotifs(ids))?.error ?? null));
  const nameOf = (list: Option[], id: string | null) => list.find((o) => o.id === id)?.name;
  const item = items.find((i) => i.id === openId) ?? null;
  return (
    <>
      {error && <div className="mb-2"><Alert tone="neg">{error}</Alert></div>}
      <ListGroup>
        {items.map((i) => (
          <li key={i.id} className="flex items-center">
            <button type="button" onClick={() => setOpenId(i.id)} className="block min-w-0 flex-1 hover:bg-ink/5">
              <RowContent
                icon={i.type === "income" ? <IconTile icon={ArrowDownLeft} fg="#14532d" bg="#dcf2e3" /> : <IconTile icon={ArrowUpRight} fg="#8e0a16" bg="#fbe3e0" />}
                title={i.description ?? i.source}
                subtitle={i.reason === "confirm" ? [nameOf(accounts, i.account_id), nameOf(categories, i.category_id)].filter(Boolean).join(" · ") : REASON[i.reason].short}
                value={rupiah(i.amount)}
                chevron={i.reason !== "confirm"}
              />
            </button>
            {i.reason === "confirm" && <button type="button" disabled={pending} onClick={() => confirm([i.id])} aria-label={`Catat ${i.description ?? i.source} ${rupiah(i.amount)}`} className="mr-3 min-h-11 shrink-0 rounded-full bg-brand px-4 text-sm font-semibold text-white disabled:opacity-60">Catat</button>}
          </li>
        ))}
      </ListGroup>
      {ready.length > 1 && <Button type="button" disabled={pending} onClick={() => confirm(ready.map((i) => i.id))} className="mt-3 w-full">{pending ? "Mencatat…" : `Catat semua (${ready.length})`}</Button>}
      <Sheet open={!!item} onClose={() => setOpenId(null)} title="Cek transaksi">
        {item && <ResolveForm key={item.id} item={item} accounts={accounts} categories={categories} onDone={() => setOpenId(null)} />}
      </Sheet>
    </>
  );
}

function ResolveForm({ item, accounts, categories, onDone }: { item: InboxItem; accounts: Option[]; categories: Cat[]; onDone: () => void }) {
  const incoming = item.type === "income";
  const [type, setType] = useState<TxnType>(item.reason === "transfer" ? "transfer" : item.type);
  // Untuk transfer, akun notifikasi adalah tujuan bila uangnya masuk, dan asal bila uangnya keluar.
  const [account, setAccount] = useState(item.account_id ?? "");
  const [other, setOther] = useState("");
  const [category, setCategory] = useState(item.category_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (action: () => ReturnType<typeof dismissNotif>) => start(async () => {
    const res = await action();
    if (res?.error) setError(res.error);
    else onDone();
  });
  const transfer = type === "transfer";
  const save = () => run(() => resolveNotif({
    id: item.id, type,
    account_id: transfer && incoming ? other : account,
    to_account_id: transfer ? (incoming ? account : other) : "",
    category_id: transfer ? "" : category,
  }));
  const pick = (id: string, label: string, value: string, set: (v: string) => void, options: Option[]) => (
    <InlineField id={id} label={label}>
      <select id={id} value={value} onChange={(e) => set(e.target.value)} className={inlineInputCls}>
        <option value="" disabled>Pilih</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </InlineField>
  );

  return (
    <div className="space-y-4">
      <div className="px-1">
        <p className="num font-display text-2xl font-bold text-ink">{rupiah(item.amount)}</p>
        <p className="text-sm text-ink-2">{item.description} · {item.source} · {formatDate(item.occurred_on)}</p>
      </div>
      {item.body && <blockquote className="whitespace-pre-line break-words rounded-2xl bg-ink/5 px-4 py-3 text-sm text-ink">{item.body}</blockquote>}
      <p className="px-1 text-sm text-ink-2">{REASON[item.reason].long}</p>
      {error && <Alert tone="neg">{error}</Alert>}
      <Segmented<TxnType>
        label="Jenis transaksi"
        value={type}
        onChange={(t) => { setType(t); if (t !== item.type) setCategory(""); else setCategory(item.category_id ?? ""); }}
        options={[{ value: "expense", label: "Pengeluaran" }, { value: "income", label: "Pemasukan" }, { value: "transfer", label: "Transfer" }]}
      />
      <ListGroup glass={false}>
        {transfer && incoming && pick("cek-lain", "Dari akun", other, setOther, accounts)}
        {pick("cek-akun", transfer ? (incoming ? "Ke akun" : "Dari akun") : "Akun", account, setAccount, accounts)}
        {transfer && !incoming && pick("cek-lain", "Ke akun", other, setOther, accounts)}
        {!transfer && pick("cek-kategori", "Kategori", category, setCategory, categories.filter((c) => c.kind === type))}
      </ListGroup>
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => dismissNotif(item.id))}>Abaikan</Button>
        <Button type="button" disabled={pending} onClick={save}>{pending ? "Menyimpan…" : item.reason === "confirm" ? "Catat" : "Simpan"}</Button>
      </div>
    </div>
  );
}
