"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import clsx from "clsx";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, ChevronDown, ChevronRight, FileText, Landmark, Nfc, Pencil, Plus } from "lucide-react";
import { BankCard } from "@/components/cards/bank-card";
import { IconTile, ListGroup, RowContent, Sheet } from "@/components/ios";
import { Alert, Button, EmptyState } from "@/components/ui";
import { AccountForm } from "@/app/(app)/pengaturan/forms";
import type { Brand } from "@/lib/brands";
import type { CardDetail } from "@/lib/card-details";
import { isChipCard } from "@/lib/emoney";
import { rupiah } from "@/lib/format";
import type { Account, Member } from "@/lib/types";
import { CardDetails, CardEditor } from "./card-sheet";
import { LimitMatcher, type LimitCategory } from "./limit-sheet";
import css from "./home-deck.module.css";

export interface HeroNumbers { available: number; income: number; expense: number; budget: number; remaining: number; savings: number; debt: number; alerts: { name: string; pct: number }[] }

const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const CARD_RATIO = 1.586;
const TILT = -26; // derajat; tumpukan rebah ke belakang, tepi atas lebih dekat
const LEAN = 0.84; // tinggi kartu rebah dibanding tinggi aslinya

/** Lingkaran besar yang menyapu kartu saldo. p = 0 penuh, 1 habis ke kiri, -1 habis ke kanan. */
function wipe(p: number, w: number, h: number): string {
  const r = Math.max(400, w * 0.8);
  const bulge = r - Math.sqrt(Math.max(0, r * r - (h / 2) ** 2)) + 2;
  const edge = (w + bulge) * (1 - Math.min(1, Math.abs(p))) - 1;
  const cx = p >= 0 ? edge - r : w - edge + r;
  return `circle(${r}px at ${cx.toFixed(1)}px 50%)`;
}

/**
 * Kartu saldo dan tumpukan kartu dalam satu tempat.
 * Geser mendatar: warna kartu saldo tersapu melengkung dan kartu-kartu jatuh menumpuk dari atas. Ketuk kartu untuk menegakkannya.
 */
export function HomeDeck({ hero, cards, others, details, brands, members, numbered, categories, waiting, isAdmin, initial }: {
  hero: HeroNumbers; cards: Account[]; others: Account[]; details: Record<string, CardDetail>; brands: Brand[]; members: Member[];
  /** Kartu yang nomornya sudah diisi. null = fitur nomor belum aktif. */
  numbered: string[] | null;
  categories: LimitCategory[];
  /** Akun dari tiap notifikasi yang belum dicatat, untuk peringatan saat mencocokkan limit */
  waiting: (string | null)[]; isAdmin: boolean; initial?: string;
}) {
  const first = cards.findIndex((c) => c.id === initial);
  const [pos, setPos] = useState<number>(initial ? 1 : 0); // posisi diam: 0 saldo, 1 atau -1 kartu
  const [pull, setPull] = useState<number | null>(null); // posisi saat jari menempel
  const [selId, setSelId] = useState<string | null>(first >= 0 ? cards[first].id : null);
  const [slide, setSlide] = useState<number | null>(null); // geseran antar kartu saat satu kartu dibuka
  const [beside, setBeside] = useState(false); // tetangga kartu berada di samping, bukan di atas
  const [size, setSize] = useState({ w: 0, hero: 0, cards: 0 });
  const [touched, setTouched] = useState(Boolean(initial)); // sudah disentuh: animasi pembuka tidak diulang
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [limitId, setLimitId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null), heroRef = useRef<HTMLDivElement>(null), cardsRef = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; axis: "x" | "y" | null; t: number } | null>(null);
  const noClick = useRef(false);

  const p = pull ?? pos;
  const open = pos !== 0;
  const sel = cards.findIndex((c) => c.id === selId);
  const single = sel >= 0;
  const card = single ? cards[sel] : null;

  useIsoLayout(() => {
    const read = () => setSize({ w: box.current?.clientWidth ?? 0, hero: heroRef.current?.offsetHeight ?? 0, cards: cardsRef.current?.offsetHeight ?? 0 });
    read();
    const ro = new ResizeObserver(read);
    for (const r of [box, heroRef, cardsRef]) if (r.current) ro.observe(r.current);
    return () => ro.disconnect();
  }, []);

  const go = (to: number) => { setTouched(true); setPos(to); if (!to) { setSelId(null); setBeside(false); } };
  const pick = (id: string | null) => { setBeside(false); setSelId(id); };

  const onDown = (e: React.PointerEvent) => {
    if ((e.pointerType === "mouse" && e.button !== 0) || !size.w) return;
    grab.current = { x: e.clientX, y: e.clientY, axis: null, t: e.timeStamp };
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = grab.current;
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (g.axis === "y") return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setTouched(true);
    }
    if (g.axis !== "x") return;
    const d = dx / size.w;
    if (!open) setPull(Math.max(-1, Math.min(1, -d)));
    else if (single) { setBeside(true); setSlide((dx < 0 && sel === cards.length - 1) || (dx > 0 && sel === 0) ? dx * 0.25 : dx); }
    else setPull(d > 0 ? Math.max(0, 1 - d) : Math.min(0, -1 - d)); // warnanya kembali dari sisi jari datang
  };
  const onUp = (e: React.PointerEvent) => {
    const g = grab.current;
    grab.current = null;
    if (!g || g.axis !== "x") return;
    noClick.current = true;
    setTimeout(() => (noClick.current = false), 0);
    const dx = e.clientX - g.x;
    const far = e.type !== "pointercancel" && (Math.abs(dx) > size.w * 0.28 || (Math.abs(dx) > 24 && Math.abs(dx) / Math.max(1, e.timeStamp - g.t) > 0.45));
    if (single && open) {
      if (far) setSelId(cards[Math.max(0, Math.min(cards.length - 1, sel + (dx < 0 ? 1 : -1)))].id);
      setSlide(null);
    } else {
      const side = Math.sign(pull ?? pos) || 1;
      setPull(null);
      if (open) { if (far) go(0); else setPos(side); } else if (far) go(dx < 0 ? 1 : -1);
    }
  };

  const cardH = size.w / CARD_RATIO;
  const step = (cards.length > 6 ? 46 : 56) + (size.w > 420 ? 8 : 0);
  const sceneH = single ? cardH : Math.max(0, cards.length - 1) * step + cardH * LEAN;
  const dropped = Math.abs(p) > 0.45; // kartu mulai jatuh saat warnanya hampir habis
  const faded = Math.min(1, Math.abs(p) * 2.4);
  const moving = pull !== null;
  const ease = moving ? "none" : undefined;

  const place = (i: number): CSSProperties => {
    const base = { zIndex: i, pointerEvents: open ? "auto" : "none" } as const;
    if (!dropped) return { ...base, opacity: 0, transform: `translateY(${-cardH * 0.7}px) rotateX(${TILT}deg)`, transitionDelay: "0ms" };
    if (!single) return { ...base, transform: `translateY(${i * step}px) rotateX(${TILT}deg)`, transitionDelay: moving ? "0ms" : `${(cards.length - 1 - i) * 45}ms` };
    if (i === sel) return { ...base, zIndex: 50, transform: `translate(${slide ?? 0}px, 0) rotateX(0deg)` };
    if (beside) return { ...base, opacity: Math.abs(i - sel) === 1 ? 1 : 0, transform: `translate(${(i - sel) * (size.w + 20) + (slide ?? 0)}px, 0) rotateX(0deg)` };
    return { ...base, opacity: 0, transform: `translateY(${-cardH * 0.9}px) rotateX(${TILT * 1.6}deg)`, pointerEvents: "none" };
  };

  const spentPct = hero.income > 0 ? Math.min(100, (hero.expense / hero.income) * 100) : hero.expense > 0 ? 100 : 0;
  const height = size.w ? size.hero + (size.cards - size.hero) * Math.min(1, Math.abs(p)) : undefined;
  const ownerOf = (a: Account) => members.find((m) => m.user_id === a.owner_user_id)?.display_name ?? "Bersama";
  const sheetCard = cards.find((c) => c.id === sheetId) ?? null;
  const limitCard = cards.find((c) => c.id === limitId) ?? null;

  return (
    <section aria-label="Saldo dan kartu" className="min-w-0">
      {notice && <div className="mb-3"><Alert tone="pos">{notice}</Alert></div>}
      <div
        ref={box}
        className="relative"
        style={{ height, touchAction: "pan-y", transition: moving ? "none" : "height .6s cubic-bezier(.3,.8,.2,1)" }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onClickCapture={(e) => { if (noClick.current) { e.preventDefault(); e.stopPropagation(); } }}
        onDragStart={(e) => e.preventDefault()}
      >
        {/* Kartu saldo */}
        <div ref={heroRef} inert={open} className={clsx("relative z-10 overflow-hidden rounded-[18px] rim", css.hero, !touched && css.enter)} style={size.w && touched ? { clipPath: wipe(p, size.w, size.hero), transition: ease ?? "clip-path .75s cubic-bezier(.5,0,.15,1)" } : { visibility: open && !size.w ? "hidden" : undefined }}>
          <div className={clsx("p-5", !touched && css.enterText)} style={touched ? { opacity: 1 - faded, transform: `translateX(${-p * 46}px)`, transition: ease ?? `opacity .35s ${open ? "0s" : ".3s"}, transform .6s cubic-bezier(.2,.8,.2,1)` } : undefined}>
            <p className="text-sm">Saldo tersedia</p>
            <p className="num font-display mt-1 whitespace-nowrap text-[clamp(1.9rem,9.4vw,2.6rem)] font-semibold leading-none tracking-tight lg:text-[2.5rem]">{rupiah(hero.available)}</p>
            <div className="mt-6 flex justify-between gap-3">
              <Link href="/pemasukan" draggable={false} className="min-w-0"><span className="flex items-center gap-1 text-xs"><ArrowDownLeft size={14} aria-hidden />Masuk bulan ini</span><span className="num block truncate text-base font-semibold">{rupiah(hero.income)}</span></Link>
              <Link href="/pengeluaran" draggable={false} className="min-w-0 text-right"><span className="flex items-center justify-end gap-1 text-xs"><ArrowUpRight size={14} aria-hidden />Keluar bulan ini</span><span className="num block truncate text-base font-semibold">{rupiah(hero.expense)}</span></Link>
            </div>
            <div role="img" aria-label={hero.income > 0 ? `${Math.round((hero.expense / hero.income) * 100)}% pemasukan bulan ini sudah dipakai` : "Belum ada pemasukan bulan ini"} className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.28)]"><span className="block h-full rounded-full bg-[#fff]" style={{ width: `${spentPct}%` }} /></div>
            <dl className="mt-5 grid grid-cols-3 gap-2 text-[clamp(10.5px,3.1vw,12px)] [&_dd]:num [&_dd]:mt-0.5 [&_dd]:truncate [&_dd]:text-[clamp(11px,3.3vw,13px)] [&_dd]:font-semibold">
              <div className="min-w-0"><dt className="truncate">Sisa anggaran</dt><dd><Link href="/anggaran" draggable={false} className="underline decoration-white/40 underline-offset-2">{hero.budget > 0 ? rupiah(hero.remaining) : "Atur"}</Link></dd></div>
              <div className="min-w-0"><dt>Tabungan</dt><dd>{rupiah(hero.savings)}</dd></div>
              <div className="min-w-0"><dt>Utang</dt><dd>{rupiah(hero.debt)}</dd></div>
            </dl>
            {hero.alerts.length > 0 && (
              <Link href="/anggaran" draggable={false} className="mt-4 flex items-center gap-2 rounded-[9px] bg-[rgba(0,0,0,.28)] px-3 py-2 text-xs font-medium"><AlertTriangle size={14} className="shrink-0" aria-hidden /><span className="min-w-0 truncate">{hero.alerts.slice(0, 2).map((a) => `${a.name} ${a.pct}%`).join(", ")} dari anggaran{hero.alerts.length > 2 ? `, ${hero.alerts.length - 2} lainnya` : ""}</span></Link>
            )}
          </div>
        </div>

        {/* Kartu dan rekening */}
        <div ref={cardsRef} inert={!open} className={clsx("absolute inset-x-0 top-0", !open && "pointer-events-none")} style={{ visibility: p === 0 && !touched ? "hidden" : undefined }}>
          <div className="-mx-4 overflow-x-clip px-4 min-[428px]:-mx-5 min-[428px]:px-5 sm:mx-0 sm:px-0">
            {cards.length > 0 ? (
              <ul aria-label="Kartu dan rekening" className={clsx("relative", css.scene, !moving && slide === null && css.settle)} style={{ height: sceneH, transition: moving ? "none" : "height .55s cubic-bezier(.3,.8,.2,1)" }}>
                {cards.map((a, i) => {
                  const balance = a.is_liability ? Math.max(0, -a.balance) : a.balance;
                  return (
                    <li key={a.id} className={css.card} style={place(i)} aria-hidden={single && i !== sel ? true : undefined}>
                      <button type="button" tabIndex={single && i !== sel ? -1 : 0} onClick={() => pick(single ? null : a.id)} className="block w-full rounded-[20px] text-left" aria-label={single ? `Tutup ${a.name}, kembali ke semua kartu` : `Buka ${a.name}, ${a.is_liability ? "utang" : "saldo"} ${rupiah(balance)}`}>
                        <BankCard account={a} brand={brands.find((b) => b.slug === a.brand)} aside={single ? undefined : `${a.is_liability ? "Utang " : ""}${rupiah(balance)}`} />
                      </button>
                      {isAdmin && open && i === sel && (
                        <button type="button" onClick={() => setSheetId(a.id)} aria-label={`Edit ${a.name}`} className={clsx("absolute bottom-[calc(5.5%-4px)] flex h-11 items-center", css.edit, a.card_network ? "right-[calc(5.5%+68px)]" : "right-[5.5%]")}>
                          <span className="flex h-[30px] items-center gap-1.5 rounded-[7px] border border-[rgba(255,255,255,.4)] bg-[rgba(0,0,0,.62)] px-2.5 text-[13px] font-semibold text-[#fff]"><Pencil size={13} aria-hidden /> Edit</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : dropped && <EmptyState title="Belum ada kartu" body={isAdmin ? "Tambahkan rekening bank, kartu, atau dompet digital." : "Administrator dapat menambahkannya."} action={isAdmin && <Button onClick={() => setAdding(true)}><Plus size={18} aria-hidden /> Tambah kartu</Button>} />}
          </div>

          {card && dropped && <CardPanel key={card.id} card={card} detail={details[card.id]} brands={brands} owner={ownerOf(card)} hasNumber={numbered?.includes(card.id) ?? null} onLimit={card.kind === "credit_card" && (isAdmin || card.credit_limit) ? () => setLimitId(card.id) : undefined} onClose={() => pick(null)} />}

          {!single && others.length > 0 && dropped && (
            <div className={clsx("pt-5", css.rise)} style={{ animationDelay: "220ms" }}>
              <ListGroup>
                {others.map((a) => (
                  <li key={a.id}>
                    <Link href={`/transaksi?akun=${a.id}`} className="block hover:bg-ink/5">
                      <RowContent icon={a.kind === "loan" ? <IconTile icon={Landmark} fg="#ffffff" bg="#7338ea" /> : <IconTile icon={Banknote} fg="#ffffff" bg="#0b7d42" />} title={a.name} subtitle={a.kind === "loan" ? "Sisa pinjaman" : "Uang tunai"} value={<span className="font-semibold text-ink">{rupiah(a.is_liability ? Math.max(0, -a.balance) : a.balance)}</span>} chevron />
                    </Link>
                  </li>
                ))}
              </ListGroup>
            </div>
          )}
        </div>
      </div>

      <div className="relative mt-1 flex h-11 items-center justify-center">
        {[["Saldo", 0], ["Kartu dan rekening", 1]].map(([label, to]) => {
          const on = open === Boolean(to);
          return (
            <button key={label} type="button" aria-label={String(label)} aria-current={on || undefined} onClick={() => go(Number(to))} className="grid h-11 w-8 place-items-center">
              <span className={clsx("h-[7px] rounded-full transition-all duration-300", on ? "w-5 bg-on-canvas" : "w-[7px] bg-on-canvas/40")} />
            </button>
          );
        })}
        {isAdmin && <button type="button" onClick={() => setAdding(true)} aria-label="Tambah kartu atau rekening" tabIndex={open ? 0 : -1} aria-hidden={!open} className={clsx("press glass-dark absolute right-0 grid size-9 place-items-center rounded-[9px] transition-opacity duration-300", !open && "pointer-events-none opacity-0")}><Plus size={19} aria-hidden /></button>}
      </div>

      <Sheet open={sheetCard !== null} onClose={() => setSheetId(null)} title="Edit kartu">
        {sheetCard && <CardEditor key={sheetCard.id} account={sheetCard} brands={brands} hasNumber={numbered?.includes(sheetCard.id) ?? null} onDone={(message) => { setSheetId(null); setNotice(message ?? null); }} />}
      </Sheet>
      <Sheet open={limitCard !== null} onClose={() => setLimitId(null)} title="Cocokkan sisa limit">
        {limitCard && <LimitMatcher key={limitCard.id} card={limitCard} payers={[...cards, ...others].filter((a) => !a.is_liability)} categories={categories} waiting={waiting.filter((id) => id === limitCard.id).length} isAdmin={isAdmin} onDone={(message) => { setLimitId(null); setNotice(message); }} />}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Tambah kartu atau rekening">
        {adding && <div className="pt-2"><AccountForm members={members} brands={brands} onSaved={(message) => { setAdding(false); setNotice(message ?? "Akun ditambahkan."); }} /></div>}
      </Sheet>
    </section>
  );
}

function CardPanel({ card, detail, brands, owner, hasNumber, onLimit, onClose }: { card: Account; detail?: CardDetail; brands: Brand[]; owner: string; hasNumber: boolean | null; onLimit?: () => void; onClose: () => void }) {
  const used = card.credit_limit ? (Math.max(0, -card.balance) / card.credit_limit) * 100 : 0;
  return (
    <div className={clsx("pt-5", css.rise)} style={{ animationDelay: "160ms" }}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-on-canvas-2">{card.is_liability ? "Utang kartu" : "Saldo"}</p>
          <p className="num font-display whitespace-nowrap text-[clamp(1.6rem,8vw,2.1rem)] font-semibold leading-tight">{rupiah(card.is_liability ? Math.max(0, -card.balance) : card.balance)}</p>
        </div>
        <button type="button" onClick={onClose} className="press glass-dark mb-1 inline-flex min-h-10 shrink-0 items-center gap-1 rounded-[9px] pl-2.5 pr-3.5 text-[13px] font-semibold"><ChevronDown size={17} aria-hidden /> Semua</button>
      </div>
      {card.kind === "credit_card" ? (
        <div className="glass mt-3 overflow-hidden rounded-[14px]">
          <div className="flex min-h-[60px] items-center justify-between gap-3 py-2 pl-4 pr-2">
            <div className="min-w-0">
              <p className="text-xs text-ink-2">{card.credit_limit ? <>Sisa limit, <span className="num">{Math.round(used)}%</span> terpakai</> : "Sisa limit"}</p>
              <p className="num truncate text-[17px] font-semibold text-ink">{card.credit_limit ? rupiah(card.credit_limit + Math.min(0, card.balance)) : "Belum diisi"}</p>
            </div>
            {onLimit && <button type="button" onClick={onLimit} className="press min-h-11 shrink-0 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white">{card.credit_limit ? "Cocokkan" : "Isi limit"}</button>}
          </div>
          <Link href={`/kartu/tagihan?akun=${card.id}`} className="flex min-h-12 items-center gap-3 border-t border-ink/10 pl-4 pr-3 text-[15px] font-medium text-ink hover:bg-ink/5"><FileText size={18} className="shrink-0 text-ink-2" aria-hidden /><span className="flex-1">Cocokkan dengan PDF tagihan</span><ChevronRight size={18} className="text-ink-2" aria-hidden /></Link>
        </div>
      ) : detail && (
        <>
        <p className="mt-1 text-[13px] text-on-canvas-2">Bulan ini masuk <span className="num font-medium text-pos">{rupiah(detail.flow.in)}</span>, keluar <span className="num font-medium text-on-canvas">{rupiah(detail.flow.out)}</span></p>
        {isChipCard(card) && <Link href={`/kartu/emoney?akun=${card.id}`} className="glass mt-3 flex min-h-[52px] items-center gap-3 rounded-[14px] pl-4 pr-3 text-[15px] font-medium text-ink"><Nfc size={19} className="shrink-0 text-ink-2" aria-hidden /><span className="flex-1">Cocokkan dengan kartu asli</span><ChevronRight size={18} className="text-ink-2" aria-hidden /></Link>}
        </>
      )}
      <CardDetails account={card} detail={detail} brands={brands} owner={owner} hasNumber={hasNumber} />
    </div>
  );
}
