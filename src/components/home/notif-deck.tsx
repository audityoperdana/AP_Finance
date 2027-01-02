"use client";

import { useState, useTransition } from "react";
import clsx from "clsx";
import { ArrowDownLeft, ArrowUpRight, RotateCcw } from "lucide-react";
import { IconTile, Sheet, SwipeRow } from "@/components/ios";
import { Alert } from "@/components/ui";
import { confirmNotifs, undoNotif } from "@/app/(app)/actions";
import { REASON, ResolveForm, type InboxItem } from "@/app/(app)/otomatis/inbox-list";
import { rupiah } from "@/lib/format";

type Option = { id: string; name: string };

/** Notifikasi yang menunggu, satu per satu. Geser kanan = catat, geser kiri atau titik = berikutnya. */
export function NotifDeck({ items, accounts, categories }: { items: InboxItem[]; accounts: Option[]; categories: (Option & { kind: "income" | "expense" })[] }) {
  const [index, setIndex] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; label: string } | null>(null); // yang baru dicatat, bisa dibatalkan
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const waiting = items.filter((i) => i.id !== done?.id);
  const at = Math.min(index, Math.max(0, waiting.length - 1));
  const item = waiting[at];
  const open = items.find((i) => i.id === openId) ?? null;
  const nameOf = (list: Option[], id: string | null) => list.find((o) => o.id === id)?.name;

  const record = (i: InboxItem) => {
    setError(null);
    if (i.reason !== "confirm") return setOpenId(i.id); // ada yang belum jelas: tanyakan dulu
    setDone({ id: i.id, label: `${i.description ?? i.source}, ${rupiah(i.amount)}` });
    start(async () => { const r = await confirmNotifs([i.id]); if (r?.error) { setError(r.error); setDone(null); } });
  };
  const undo = () => start(async () => {
    if (!done) return;
    const r = await undoNotif(done.id);
    if (r?.error) setError(r.error); else setDone(null);
  });

  if (!item && !done) return error ? <Alert tone="neg">{error}</Alert> : null;
  return (
    <section aria-label={`${waiting.length} notifikasi menunggu`} className="space-y-2">
      {error && <Alert tone="neg">{error}</Alert>}
      {item && (
        <div className="glass overflow-hidden rounded-[18px]">
          <SwipeRow as="div" key={item.id} label={`${item.description ?? item.source} ${rupiah(item.amount)}`} commit={{ label: item.reason === "confirm" ? "Catat" : "Periksa", tone: "done", disabled: pending, onCommit: () => record(item) }} onLeft={waiting.length > 1 ? () => setIndex((at + 1) % waiting.length) : undefined}>
            <button type="button" onClick={() => setOpenId(item.id)} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left">
              {item.type === "income" ? <IconTile className="!size-10 !rounded-[10px]" icon={ArrowDownLeft} fg="#14532d" bg="#dcf2e3" /> : <IconTile className="!size-10 !rounded-[10px]" icon={ArrowUpRight} fg="#8e0a16" bg="#fbe3e0" />}
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-ink-2">{item.source}</span>
                <span className="block truncate text-[15px] font-semibold text-ink">{item.description ?? (item.type === "income" ? "Uang masuk" : "Uang keluar")}</span>
                <span className={clsx("block truncate text-xs", item.reason === "confirm" ? "text-ink-2" : "font-medium text-warn")}>{item.reason === "confirm" ? [nameOf(accounts, item.account_id), nameOf(categories, item.category_id)].filter(Boolean).join(", ") : REASON[item.reason].short}</span>
              </span>
              <span className={clsx("num shrink-0 text-[15px] font-semibold", item.type === "income" ? "text-pos" : "text-ink")}>{item.type === "income" ? "+" : "−"}{rupiah(item.amount)}</span>
            </button>
          </SwipeRow>
          <div className="flex min-h-9 items-center justify-between gap-3 border-t border-ink/10 pl-4 pr-2 text-xs text-ink-2">
            <span>{item.reason === "confirm" ? "Geser ke kanan untuk mencatat" : "Ketuk untuk memeriksa"}</span>
            {waiting.length > 1 && (
              <span className="flex">
                {waiting.slice(0, 8).map((w, i) => (
                  <button key={w.id} type="button" aria-label={`Notifikasi ${i + 1} dari ${waiting.length}`} aria-current={i === at || undefined} onClick={() => setIndex(i)} className="grid h-9 w-6 place-items-center"><span className={clsx("h-1.5 rounded-full transition-all", i === at ? "w-4 bg-ink" : "w-1.5 bg-ink/35")} /></button>
                ))}
              </span>
            )}
          </div>
        </div>
      )}
      {done && (
        <div role="status" className="glass flex min-h-12 items-center gap-3 rounded-[12px] pl-4 pr-1.5 text-sm">
          <span className="num min-w-0 flex-1 truncate">{pending ? "Menyimpan" : "Tercatat"}: {done.label}</span>
          <button type="button" disabled={pending} onClick={undo} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 font-semibold text-brand disabled:opacity-60"><RotateCcw size={15} aria-hidden /> Batalkan</button>
        </div>
      )}
      <Sheet open={!!open} onClose={() => setOpenId(null)} title="Cek transaksi">
        {open && <ResolveForm key={open.id} item={open} accounts={accounts} categories={categories} onDone={() => setOpenId(null)} />}
      </Sheet>
    </section>
  );
}
