"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, ExternalLink, Pencil, Plus, RotateCcw, ShoppingBag, Trash2 } from "lucide-react";
import { ConfirmSheet, ListGroup, ListSection, Segmented, Sheet, SwipeRow, inlineInputCls } from "@/components/ios";
import { Alert, Button, Card, EmptyState } from "@/components/ui";
import { deleteWish, markWishPurchased, saveWish, setWishWanted, type ActionResult } from "@/app/(app)/actions";
import { formatDate, formatNumber, parseRupiahInput, rupiah, todayJakarta } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Account, type Category } from "@/lib/types";

export interface WishItem { id: string; name: string; url: string | null; price: number | null; notes: string | null; status: "wanted" | "purchased"; purchased_at: string | null; transaction_id: string | null; created_at: string }

const host = (url: string | null) => { if (!url) return null; try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return null; } };

export function Wishlist({ items, accounts, categories, setupNeeded }: { items: WishItem[]; accounts: Account[]; categories: Category[]; setupNeeded: boolean }) {
  const [tab, setTab] = useState<"wanted" | "purchased">("wanted");
  const [editing, setEditing] = useState<WishItem | "new" | null>(null);
  const [buying, setBuying] = useState<WishItem | null>(null);
  const [removing, setRemoving] = useState<WishItem | null>(null);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [pending, startTransition] = useTransition();

  const wanted = items.filter((i) => i.status === "wanted");
  const bought = items.filter((i) => i.status === "purchased");
  const list = tab === "wanted" ? wanted : bought;
  const wantedTotal = wanted.reduce((s, i) => s + (i.price ?? 0), 0);
  const noPrice = wanted.filter((i) => !i.price).length;

  const run = (fn: (s: ActionResult, fd: FormData) => Promise<ActionResult>, id: string, after?: () => void) => {
    const fd = new FormData();
    fd.set("id", id);
    startTransition(async () => { const res = await fn(undefined, fd); after?.(); setNotice(res); });
  };

  if (setupNeeded) {
    return <Alert tone="warn" title="Wishlist belum aktif">Jalankan file migrasi 20261213000000_bills_wishlist.sql di Supabase SQL Editor, lalu muat ulang halaman ini.</Alert>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Card tile className="!p-5">
        <p className="text-xs text-ink-2">Total yang ingin dibeli</p>
        <p className="num font-display text-[28px] font-bold leading-tight text-ink">{rupiah(wantedTotal)}</p>
        <p className="mt-1 text-xs text-ink-2">{wanted.length} barang{noPrice ? `, ${noPrice} belum ada harganya` : ""} · {bought.length} sudah dibeli</p>
      </Card>

      <Segmented onNavy label="Tampilan wishlist" value={tab} onChange={setTab} options={[{ value: "wanted", label: `Ingin dibeli (${wanted.length})` }, { value: "purchased", label: `Sudah dibeli (${bought.length})` }]} />

      {notice?.error && <Alert tone="neg">{notice.error}</Alert>}
      {notice?.ok && <Alert tone="pos">{notice.message}</Alert>}

      {list.length === 0 ? (
        <EmptyState
          title={tab === "wanted" ? "Wishlist masih kosong" : "Belum ada yang dibeli"}
          body={tab === "wanted" ? "Simpan barang yang ingin dibeli beserta tautan tokonya, supaya bisa direncanakan bersama." : "Ketuk lingkaran di samping barang saat sudah membelinya."}
        />
      ) : (
        <ListSection onNavy footer={tab === "wanted" ? "Ketuk lingkaran saat barang sudah dibeli. Geser ke kiri untuk mengubah atau menghapus." : undefined}>
          <ListGroup>
            {list.map((i) => {
              const h = host(i.url);
              return (
                <SwipeRow
                  key={i.id}
                  label={i.name}
                  actions={[
                    { label: "Ubah", icon: Pencil, tone: "edit", onAction: () => setEditing(i) },
                    ...(i.status === "purchased" ? [{ label: "Batal beli", icon: RotateCcw, tone: "archive" as const, onAction: () => run(setWishWanted, i.id) }] : []),
                    { label: "Hapus", icon: Trash2, tone: "delete", onAction: () => setRemoving(i) },
                  ]}
                >
                  <div className="flex min-h-[60px] items-center gap-3 py-2 pl-2.5 pr-3">
                    <button
                      type="button"
                      onClick={() => (i.status === "wanted" ? setBuying(i) : undefined)}
                      disabled={i.status === "purchased"}
                      className="grid size-11 shrink-0 place-items-center rounded-full"
                      aria-label={i.status === "wanted" ? `Tandai ${i.name} sudah dibeli` : `${i.name} sudah dibeli`}
                    >
                      <span className={clsx("grid size-[26px] place-items-center rounded-full border-2", i.status === "purchased" ? "border-pos bg-pos text-white" : "border-ink/35")}>
                        {i.status === "purchased" && <Check size={15} strokeWidth={3} aria-hidden />}
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={clsx("truncate text-[15px] font-medium", i.status === "purchased" ? "text-ink-2" : "text-ink")}>{i.name}</p>
                      <p className="truncate text-xs text-ink-2">
                        {i.status === "purchased" && i.purchased_at ? `Dibeli ${formatDate(i.purchased_at.slice(0, 10))}${i.transaction_id ? " · tercatat" : ""}` : h ?? i.notes ?? "Tanpa tautan"}
                      </p>
                    </div>
                    <span className="num shrink-0 text-[15px] font-semibold text-ink">{i.price ? rupiah(i.price) : "—"}</span>
                    {i.url && (
                      <a href={i.url} target="_blank" rel="noopener noreferrer nofollow" className="grid size-11 shrink-0 place-items-center rounded-full text-brand hover:bg-brand-soft" aria-label={`Buka tautan ${i.name}${h ? ` di ${h}` : ""}`}>
                        <ExternalLink size={18} aria-hidden />
                      </a>
                    )}
                  </div>
                </SwipeRow>
              );
            })}
          </ListGroup>
        </ListSection>
      )}

      <ListGroup>
        <li>
          <button type="button" onClick={() => setEditing("new")} className="flex min-h-[52px] w-full items-center gap-3.5 pl-4 text-[15px] font-semibold text-brand">
            <span className="grid size-[30px] place-items-center rounded-full bg-brand text-white" aria-hidden><Plus size={18} /></span>
            Tambah barang
          </button>
        </li>
      </ListGroup>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Barang baru" : "Ubah barang"}>
        {editing !== null && <WishEditor key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} onDone={(r) => { setEditing(null); setNotice(r); setTab("wanted"); }} />}
      </Sheet>

      <Sheet open={buying !== null} onClose={() => setBuying(null)} title="Tandai sudah dibeli">
        {buying && <BuyForm key={buying.id} item={buying} accounts={accounts} categories={categories} onDone={(r) => { setBuying(null); setNotice(r); }} />}
      </Sheet>

      <ConfirmSheet
        open={removing !== null}
        onClose={() => setRemoving(null)}
        pending={pending}
        title={`Hapus “${removing?.name}” dari wishlist?`}
        message={removing?.transaction_id ? "Transaksi pembeliannya tetap tersimpan." : "Tindakan ini tidak bisa dibatalkan."}
        confirmLabel="Hapus"
        onConfirm={() => removing && run(deleteWish, removing.id, () => setRemoving(null))}
      />
    </div>
  );
}

const rowCls = "flex min-h-[52px] items-center gap-3 px-4";

function WishEditor({ item, onDone }: { item: WishItem | null; onDone: (r: ActionResult) => void }) {
  const [state, action, pending] = useActionState(saveWish, undefined);
  const [price, setPrice] = useState(item?.price ? formatNumber(item.price) : "");
  useEffect(() => { if (state?.ok) onDone(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per result
  return (
    <form action={action} className="space-y-4 pt-2">
      {item && <input type="hidden" name="id" value={item.id} />}
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className={rowCls}><label htmlFor="w-name" className="w-20 shrink-0 text-[15px]">Barang</label><input id="w-name" name="name" required maxLength={120} defaultValue={item?.name} placeholder="mis. Air fryer" className={inlineInputCls} autoFocus /></li>
        <li className={rowCls}><label htmlFor="w-price" className="w-20 shrink-0 text-[15px]">Harga</label><span className="text-ink-2" aria-hidden>Rp</span><input id="w-price" name="price" inputMode="numeric" value={price} onChange={(e) => { const n = parseRupiahInput(e.target.value); setPrice(n ? formatNumber(n) : ""); }} placeholder="opsional" className={`num ${inlineInputCls}`} /></li>
        <li className={rowCls}><label htmlFor="w-url" className="w-20 shrink-0 text-[15px]">Tautan</label><input id="w-url" name="url" type="url" inputMode="url" maxLength={2000} defaultValue={item?.url ?? ""} placeholder="https://…" className={inlineInputCls} /></li>
        <li className={rowCls}><label htmlFor="w-notes" className="w-20 shrink-0 text-[15px]">Catatan</label><input id="w-notes" name="notes" maxLength={280} defaultValue={item?.notes ?? ""} placeholder="warna, ukuran, untuk siapa" className={inlineInputCls} /></li>
      </ul>
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : item ? "Simpan perubahan" : "Tambah ke wishlist"}</Button>
    </form>
  );
}

function BuyForm({ item, accounts, categories, onDone }: { item: WishItem; accounts: Account[]; categories: Category[]; onDone: (r: ActionResult) => void }) {
  const [state, action, pending] = useActionState(markWishPurchased, undefined);
  const [record, setRecord] = useState(true);
  const [price, setPrice] = useState(item.price ? formatNumber(item.price) : "");
  const [requestId] = useState(() => crypto.randomUUID());
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
  const expenseCats = useMemo(() => categories.filter((c) => c.kind === "expense" && !c.archived_at), [categories]);
  const defaultCat = expenseCats.find((c) => /belanja/i.test(c.name))?.id ?? "";
  useEffect(() => { if (state?.ok) onDone(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per result
  return (
    <form action={action} className="space-y-4 pt-2">
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="record" value={record ? "1" : "0"} />
      <input type="hidden" name="client_request_id" value={requestId} />
      <p className="flex items-center gap-2 px-1 text-[15px] font-medium"><ShoppingBag size={18} className="text-brand" aria-hidden />{item.name}</p>
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className={rowCls}><label htmlFor="b-price" className="w-24 shrink-0 text-[15px]">Dibayar</label><span className="text-ink-2" aria-hidden>Rp</span><input id="b-price" name="amount" inputMode="numeric" value={price} onChange={(e) => { const n = parseRupiahInput(e.target.value); setPrice(n ? formatNumber(n) : ""); }} placeholder="0" className={`num ${inlineInputCls}`} /></li>
        <li className={rowCls}>
          <label htmlFor="b-record" className="flex-1 text-[15px]">Catat sebagai pengeluaran</label>
          <button id="b-record" type="button" role="switch" aria-checked={record} onClick={() => setRecord((v) => !v)} className={clsx("relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors", record ? "bg-pos" : "bg-ink/20")}>
            <span className={clsx("absolute top-0.5 size-[27px] rounded-full bg-white shadow transition-transform", record ? "translate-x-[22px]" : "translate-x-0.5")} />
          </button>
        </li>
        {record && (
          <>
            <li className={rowCls}><label htmlFor="b-acc" className="w-24 shrink-0 text-[15px]">Dari akun</label>
              <select id="b-acc" name="account_id" required className={inlineInputCls} defaultValue={activeAccounts[0]?.id}>{activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>)}</select></li>
            <li className={rowCls}><label htmlFor="b-cat" className="w-24 shrink-0 text-[15px]">Kategori</label>
              <select id="b-cat" name="category_id" required className={inlineInputCls} defaultValue={defaultCat}><option value="" disabled>Pilih…</option>{expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></li>
            <li className={rowCls}><label htmlFor="b-date" className="w-24 shrink-0 text-[15px]">Tanggal</label><input id="b-date" name="occurred_on" type="date" defaultValue={todayJakarta()} max={todayJakarta()} className={inlineInputCls} /></li>
          </>
        )}
      </ul>
      {!record && <input type="hidden" name="occurred_on" value={todayJakarta()} />}
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Tandai sudah dibeli"}</Button>
    </form>
  );
}
