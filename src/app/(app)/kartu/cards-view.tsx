"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { CardCarousel } from "@/components/cards/card-carousel";
import { CardWallet } from "@/components/cards/card-wallet";
import { AddOrb, TransferOrb } from "@/components/app/quick-actions";
import { CardFields, type CardDraft } from "@/components/cards/card-fields";
import { ListGroup, ListSection, RowContent, Sheet, inlineInputCls } from "@/components/ios";
import { Alert, Button, Card, EmptyState, PageHeader, Progress } from "@/components/ui";
import { AccountForm } from "../pengaturan/forms";
import { saveCard, type ActionResult } from "@/app/(app)/actions";
import { guessBrand, type Brand } from "@/lib/brands";
import { formatDate, rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Account, type AccountKind, type Member } from "@/lib/types";

export interface CardDetail {
  subscriptions: { id: string; name: string; brand: string | null; amount: number; frequency: "monthly" | "yearly"; next: string | null }[];
  monthly: number;
  /** Uang masuk dan keluar bulan ini, transfer ikut dihitung */
  flow: { in: number; out: number };
  recent: { id: string; label: string; date: string; amount: number; incoming: boolean }[];
}

/** Tulisan di saku dompet, pilihan pemilik aplikasi */
const WALLET_LABEL = "audityoperdana";

export function CardsView({ cards, brands, members, details, isAdmin, initialId }: { cards: Account[]; brands: Brand[]; members: Member[]; details: Record<string, CardDetail>; isAdmin: boolean; initialId?: string }) {
  const [openId, setOpenId] = useState<string | null>(cards.some((c) => c.id === initialId) ? initialId! : null); // null = dompet
  const [kind, setKind] = useState<AccountKind | "all">("all");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const card = cards.find((c) => c.id === openId);
  const detail = card && details[card.id];
  const owners = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));

  const limitPct = card?.credit_limit ? (Math.max(0, -card.balance) / card.credit_limit) * 100 : 0;
  const kinds = [...new Set(cards.map((c) => c.kind))];
  const shown = cards.filter((c) => kind === "all" || c.kind === kind);
  const own = shown.filter((c) => !c.is_liability).reduce((t, c) => t + c.balance, 0);
  const debt = shown.filter((c) => c.is_liability).reduce((t, c) => t + Math.max(0, -c.balance), 0);
  const show = (id: string | null) => { setOpenId(id); window.scrollTo({ top: 0 }); };

  return (
    <>
      {openId ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          <button type="button" onClick={() => show(null)} className="press glass-dark inline-flex min-h-11 items-center gap-1.5 rounded-full pl-3 pr-4 text-sm font-semibold"><ChevronLeft size={18} aria-hidden /> Semua kartu</button>
          <h1 className="sr-only">Kartu & Rekening</h1>
        </div>
      ) : <PageHeader title="Kartu & Rekening" />}
      {notice?.ok && <div className="mb-4"><Alert tone="pos">{notice.message}</Alert></div>}
      {cards.length === 0 && !isAdmin ? (
        <EmptyState title="Belum ada kartu" body="Administrator dapat menambahkan rekening bank, kartu, dan dompet digital." />
      ) : openId ? (
        <CardCarousel accounts={cards} brands={brands} owners={owners} initialId={openId} onActive={(i) => setOpenId(cards[i]?.id ?? "new")} onAdd={isAdmin ? () => setAdding(true) : undefined} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Card tile="bottom" data-hue="blue" className="!p-6">
            <p className="text-sm">Total saldo</p>
            <p className="num font-display whitespace-nowrap text-[clamp(1.7rem,8.6vw,2.5rem)] font-semibold leading-tight">{rupiah(own)}</p>
            <div className="mt-6 flex items-end gap-5 text-sm">
              <p><span className="block text-xs">Utang kartu</span><span className="num font-semibold">{rupiah(debt)}</span></p>
              <p><span className="block text-xs">Jumlah</span><span className="font-semibold">{shown.length} kartu</span></p>
              <span className="ml-auto flex shrink-0 gap-2"><TransferOrb />{isAdmin && <AddOrb label="Tambah kartu" onClick={() => setAdding(true)} />}</span>
            </div>
          </Card>
          <div>
            {kinds.length > 1 && (
              <div className="relative mb-3 w-fit">
                <select aria-label="Tampilkan jenis akun" value={kind} onChange={(e) => setKind(e.target.value as AccountKind | "all")} className="glass-dark min-h-11 appearance-none rounded-full pl-4 pr-10 text-sm font-semibold [&>option]:text-[#121216]">
                  <option value="all">Semua akun</option>
                  {kinds.map((k) => <option key={k} value={k}>{ACCOUNT_KIND_LABEL[k]}</option>)}
                </select>
                <ChevronDown size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" aria-hidden />
              </div>
            )}
            {shown.length > 0 && <CardWallet key={kind} accounts={shown} brands={brands} label={WALLET_LABEL} onOpen={show} />}
          </div>
        </div>
      )}

      {card && detail && (
        <div className="mx-auto mt-4 max-w-2xl space-y-6">
          <Card tile className="!p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm">{card.is_liability ? "Utang kartu" : "Saldo"} {card.name}</p>
                <p className="num font-display whitespace-nowrap text-[2rem] font-semibold leading-tight">{rupiah(card.is_liability ? Math.max(0, -card.balance) : card.balance)}</p>
              </div>
              {isAdmin && <button type="button" onClick={() => setEditing(card)} className="orb press !inline-flex min-h-11 shrink-0 items-center gap-2 px-4 text-sm font-semibold"><Pencil size={16} aria-hidden /> Ubah kartu</button>}
            </div>
            {card.kind === "credit_card" && card.credit_limit ? (
              <div className="mt-4">
                <Progress value={limitPct} tone="brand" label="Limit kartu terpakai" />
                <p className="num mt-2 w-fit rounded-full bg-black/35 px-2.5 py-1 text-xs">{Math.round(limitPct)}% limit terpakai, sisa {rupiah(card.credit_limit + Math.min(0, card.balance))}</p>
              </div>
            ) : (
              <dl className="mt-4 flex gap-6 border-t border-white/25 pt-3 text-sm">
                <div><dt className="text-xs">Masuk bulan ini</dt><dd className="num font-semibold">{rupiah(detail.flow.in)}</dd></div>
                <div><dt className="text-xs">Keluar bulan ini</dt><dd className="num font-semibold">{rupiah(detail.flow.out)}</dd></div>
              </dl>
            )}
          </Card>

          <ListSection onNavy title={detail.subscriptions.length ? `Langganan dari kartu ini, sekitar ${rupiah(detail.monthly)} per bulan` : "Langganan dari kartu ini"}>
            <ListGroup>
              {detail.subscriptions.map((s) => (
                <li key={s.id}>
                  <Link href={s.next ? `/langganan?tanggal=${s.next}` : "/langganan"} className="block hover:bg-brand-soft">
                    <RowContent icon={<BrandLogo brand={brands.find((b) => b.slug === s.brand)} name={s.name} size={36} />} title={s.name} subtitle={s.next ? `Ditarik ${formatDate(s.next)}` : undefined} value={`${rupiah(s.amount)}${s.frequency === "yearly" ? "/thn" : ""}`} chevron />
                  </Link>
                </li>
              ))}
              {!detail.subscriptions.length && <li className="px-4 py-4 text-sm text-ink-2">Belum ada. Pilih kartu ini sebagai sumber bayar saat menambah langganan.</li>}
            </ListGroup>
          </ListSection>

          <ListSection onNavy title="Transaksi terakhir">
            <ListGroup>
              {detail.recent.map((t) => (
                <li key={t.id}>
                  <Link href={`/transaksi/${t.id}`} className="block hover:bg-brand-soft">
                    <RowContent title={t.label} subtitle={formatDate(t.date)} value={<span className={t.incoming ? "font-semibold text-pos" : "font-semibold text-ink"}>{t.incoming ? "+" : "−"}{rupiah(t.amount)}</span>} />
                  </Link>
                </li>
              ))}
              {detail.recent.length ? (
                <li><Link href={`/transaksi?akun=${card.id}`} className="flex min-h-[52px] items-center justify-between px-4 text-[15px] font-semibold text-brand">Lihat semua transaksi <ChevronRight size={18} aria-hidden /></Link></li>
              ) : <li className="px-4 py-4 text-sm text-ink-2">Belum ada transaksi di akun ini.</li>}
            </ListGroup>
          </ListSection>
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Tambah kartu">
        {adding && <div className="pt-2"><AccountForm members={members} brands={brands} onSaved={() => { setAdding(false); setNotice({ ok: true, message: "Kartu ditambahkan." }); }} /></div>}
      </Sheet>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Ubah kartu">
        {editing && <CardEditor key={editing.id} account={editing} brands={brands} onDone={(r) => { setEditing(null); setNotice(r); }} />}
      </Sheet>
    </>
  );
}

function CardEditor({ account, brands, onDone }: { account: Account; brands: Brand[]; onDone: (r: ActionResult) => void }) {
  const [state, action, pending] = useActionState(saveCard, undefined);
  const [name, setName] = useState(account.name);
  const [draft, setDraft] = useState<CardDraft>({
    brand: account.brand ?? guessBrand(brands, account.name, ["bank", "wallet"])?.slug ?? null,
    last4: account.last4 ?? "", card_network: account.card_network ?? "", card_theme: account.card_theme ?? "",
  });
  useEffect(() => { if (state?.ok) onDone(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- sekali per hasil
  return (
    <form action={action} className="space-y-4 pt-2">
      <input type="hidden" name="id" value={account.id} />
      <CardFields brands={brands} kind={account.kind} name={name} value={draft} onChange={setDraft} />
      <ul className="overflow-hidden rounded-[14px] bg-white">
        <li className="flex min-h-[52px] items-center gap-3 px-4">
          <label htmlFor="ce-name" className="w-28 shrink-0 text-[15px]">Nama akun</label>
          <input id="ce-name" name="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={inlineInputCls} />
        </li>
      </ul>
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan kartu"}</Button>
    </form>
  );
}
