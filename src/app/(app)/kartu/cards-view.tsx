"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ChevronRight, Pencil, Plus } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { CardCarousel } from "@/components/cards/card-carousel";
import { CARD_TYPE } from "@/components/cards/bank-card";
import { CardFields, type CardDraft } from "@/components/cards/card-fields";
import { ListGroup, ListSection, RowContent, Sheet, inlineInputCls } from "@/components/ios";
import { Alert, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { AccountForm } from "../pengaturan/forms";
import { saveCard, type ActionResult } from "@/app/(app)/actions";
import { guessBrand, type Brand } from "@/lib/brands";
import { formatDate, rupiah } from "@/lib/format";
import type { Account, Member } from "@/lib/types";

export interface CardDetail {
  subscriptions: { id: string; name: string; brand: string | null; amount: number; frequency: "monthly" | "yearly"; next: string | null }[];
  monthly: number;
  recent: { id: string; label: string; date: string; amount: number; incoming: boolean }[];
}

export function CardsView({ cards, brands, members, details, isAdmin, initialId }: { cards: Account[]; brands: Brand[]; members: Member[]; details: Record<string, CardDetail>; isAdmin: boolean; initialId?: string }) {
  const [index, setIndex] = useState(Math.max(0, cards.findIndex((c) => c.id === initialId)));
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const card = cards[index] as Account | undefined; // undefined = geser sampai "Tambah kartu"
  const detail = card && details[card.id];
  const owners = Object.fromEntries(members.map((m) => [m.user_id, m.display_name]));

  return (
    <>
      <PageHeader title="Kartu & Rekening" action={isAdmin && <Button variant="secondary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden /> Tambah</Button>} />
      {notice?.ok && <div className="mb-4"><Alert tone="pos">{notice.message}</Alert></div>}
      {cards.length === 0 && !isAdmin ? (
        <EmptyState title="Belum ada kartu" body="Administrator dapat menambahkan rekening bank, kartu, dan dompet digital." />
      ) : (
        <CardCarousel accounts={cards} brands={brands} owners={owners} initialId={initialId} onActive={setIndex} onAdd={isAdmin ? () => setAdding(true) : undefined} />
      )}

      {card && detail && (
        <div className="mx-auto mt-4 max-w-2xl space-y-6">
          <Card className="!p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-ink-2">{card.is_liability ? "Utang kartu" : "Saldo"} {card.name}</p>
                <p className="num font-display whitespace-nowrap text-[26px] font-bold leading-tight text-ink">{rupiah(card.is_liability ? Math.max(0, -card.balance) : card.balance)}</p>
                {card.kind === "credit_card" && card.credit_limit ? <p className="num text-sm text-ink-2">Sisa limit {rupiah(card.credit_limit + Math.min(0, card.balance))}</p> : <p className="text-sm text-ink-2">{CARD_TYPE[card.kind]}</p>}
              </div>
              {isAdmin && <button type="button" onClick={() => setEditing(card)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-brand-soft px-4 text-sm font-semibold text-brand"><Pencil size={16} aria-hidden /> Ubah kartu</button>}
            </div>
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
