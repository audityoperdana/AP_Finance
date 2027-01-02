"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { setSubscriptionPaused } from "@/app/(app)/actions";
import type { Bill } from "@/lib/bills";
import { brandTint, type Brand } from "@/lib/brands";
import { formatDate, rupiah } from "@/lib/format";
import { cycleLabel, cycleOf, monthlyCost, reviewFacts, yearlyCost, type PaymentIndex, type ReviewFacts } from "@/lib/subscriptions";

type Phase = "cards" | "confirm" | "working" | "done";
const STRIP = 68; // tinggi kepala kartu berikutnya yang mengintip di bawah
const EASE = "cubic-bezier(.3,1.1,.4,1)";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const perCycle = (b: Bill) => `${rupiah(b.amount)} per ${cycleLabel(cycleOf(b))}`;

/**
 * Tinjau langganan satu per satu: kartu layar penuh berwarna merek, kartu berikutnya naik dari bawah,
 * lalu geser untuk menjeda yang dipilih. Yang dijeda hanya catatan di aplikasi ini.
 */
export function ReviewFlow({ bills, paid, brands, today, onClose }: { bills: Bill[]; paid: PaymentIndex; brands: Brand[]; today: string; onClose: (message?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Dibekukan saat dibuka: menjeda memuat ulang data halaman, tetapi alur ini tidak boleh berubah di tengah jalan.
  const [items] = useState(() => [...bills].sort((a, b) => yearlyCost(b) - yearlyCost(a)).map((bill, i) => {
    const brand = brands.find((x) => x.slug === bill.brand);
    return { bill, brand, tint: brandTint(brand, bill.name), facts: reviewFacts(bill, paid, today, i % 2 === 0) };
  }));
  const [step, setStep] = useState(0);
  const [stop, setStop] = useState<Record<string, boolean>>({});
  const [phase, setPhase] = useState<Phase>("cards");
  const [failed, setFailed] = useState<string[]>([]);

  const picked = items.filter((x) => stop[x.bill.id]);
  const paused = picked.filter((x) => !failed.includes(x.bill.name));
  const total = items.reduce((s, x) => s + yearlyCost(x.bill), 0);
  const saved = (list: typeof items) => list.reduce((s, x) => s + yearlyCost(x.bill), 0);
  const tints = useMemo(() => (picked.length ? picked : items).map((x) => x.tint), [picked, items]);

  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  useEffect(() => { panel.current?.querySelector<HTMLElement>("[data-focus]:not([inert] *)")?.focus({ preventScroll: true }); }, [step, phase]);

  const choose = (id: string, value: boolean) => {
    setStop({ ...stop, [id]: value });
    if (step < items.length - 1) setStep(step + 1);
    else setPhase(value || picked.some((x) => x.bill.id !== id) ? "confirm" : "done");
  };
  const run = async () => {
    setPhase("working");
    const bad: string[] = [];
    const work = async () => {
      for (const x of picked) {
        const fd = new FormData();
        fd.set("id", x.bill.id); fd.set("pause", "1");
        const res = await setSubscriptionPaused(undefined, fd).catch(() => ({ error: "Koneksi terputus" }));
        if (!res || "error" in res && res.error) bad.push(x.bill.name);
      }
    };
    await Promise.all([work(), wait(1900)]);
    setFailed(bad);
    setPhase("done");
  };
  const finish = () => onClose(phase === "done" && paused.length ? `${paused.length} langganan dijeda. Bisa dilanjutkan dari tab Dijeda.` : undefined);

  return (
    <dialog
      ref={ref} aria-label="Tinjau langganan"
      onCancel={(e) => { e.preventDefault(); if (phase !== "working") finish(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-[#fff] backdrop:bg-black/85 sm:grid sm:place-items-center"
    >
      <div ref={panel} className="relative h-full w-full overflow-hidden bg-[#000] sm:h-[min(860px,94dvh)] sm:max-w-[430px] sm:rounded-[22px]">
        {items.map((x, i) => (
          <ReviewCard
            key={x.bill.id} item={x} index={i} count={items.length} ahead={i - step} hidden={phase !== "cards"}
            onBack={step > 0 ? () => setStep(step - 1) : undefined} onClose={finish} onChoose={(v) => choose(x.bill.id, v)}
          />
        ))}

        {phase !== "cards" && (
          <div className="absolute inset-0 z-40 flex flex-col" style={{ animation: "fade-in .5s ease-out" }}>
            <Mesh tints={tints} calm={phase === "done"} />
            {phase === "confirm" && (
              <>
                <div className="relative flex justify-between p-4 pt-[calc(env(safe-area-inset-top)+1rem)]">
                  <Round label="Kembali ke kartu terakhir" onClick={() => setPhase("cards")}><ChevronLeft size={20} aria-hidden /></Round>
                  <Round label="Tutup" onClick={finish}><X size={20} aria-hidden /></Round>
                </div>
                <div className="relative mx-2 mb-2 mt-auto flex max-h-[80%] flex-col rounded-[20px] bg-[#17171b]/95 p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-[inset_0_1.5px_1px_-.5px_rgba(255,255,255,.3)]" style={{ animation: `rise .6s ${EASE} both` }}>
                  <h2 data-focus tabIndex={-1} className="font-display text-2xl font-semibold leading-tight outline-none">Jeda {picked.length} langganan?</h2>
                  <p className="mt-1 text-sm text-[#c9c9d2]"><span className="num font-semibold text-[#fff]">{rupiah(saved(picked))}</span> lebih hemat setahun</p>
                  <ul className="my-4 min-h-0 flex-1 overflow-y-auto">
                    {picked.map((x) => (
                      <li key={x.bill.id} className="flex min-h-14 items-center gap-3 border-t border-white/10 first:border-0">
                        <BrandLogo brand={x.brand} name={x.bill.name} size={36} />
                        <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{x.bill.name}</span>
                        <span className="num text-sm">{perCycle(x.bill)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mb-4 rounded-[13px] bg-white/10 px-3.5 py-2.5 text-[13px] leading-snug">Ini menghentikan tagihan dan pengingat di aplikasi ini saja. Agar tidak ditagih lagi, batalkan juga di aplikasi penyedianya.</p>
                  <SlideToConfirm label={`Geser untuk menjeda ${picked.length}`} onConfirm={run} />
                </div>
              </>
            )}
            {phase === "working" && (
              <div role="status" className="relative m-auto px-6 text-center">
                <p className="text-lg">Menjeda</p>
                <p className="num font-display text-[2.6rem] font-semibold leading-tight">{rupiah(picked.reduce((s, x) => s + monthlyCost(x.bill), 0))}</p>
                <p className="text-lg">per bulan</p>
              </div>
            )}
            {phase === "done" && (
              <div className="relative flex h-full flex-col overflow-y-auto p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-[calc(env(safe-area-inset-top)+3rem)]">
                <h2 data-focus tabIndex={-1} className="text-center font-display text-[1.7rem] font-semibold leading-tight outline-none">
                  {paused.length ? <>Hemat <span className="num">{rupiah(paused.reduce((s, x) => s + monthlyCost(x.bill), 0))}</span> per bulan</> : failed.length ? "Belum ada yang dijeda" : "Semua dipertahankan"}
                </h2>
                <Gauge share={total ? saved(paused) / total : 0} value={rupiah(saved(paused))} />
                <dl className="mt-auto divide-y divide-white/20 text-[15px]">
                  <Row label="Sebelum ditinjau" value={`${rupiah(Math.round(total / 12))}/bln`} />
                  <Row label="Sekarang" value={`${rupiah(Math.round((total - saved(paused)) / 12))}/bln`} />
                </dl>
                {failed.length > 0 && <p role="alert" className="mt-3 rounded-[13px] bg-black/45 px-3.5 py-2.5 text-sm">Gagal dijeda: {failed.join(", ")}. Coba lagi dari daftar langganan.</p>}
                {paused.length > 0 && <p className="mt-3 rounded-[13px] bg-black/45 px-3.5 py-2.5 text-[13px] leading-snug">Berikutnya, batalkan {paused.map((x) => x.bill.name).join(", ")} di aplikasi penyedianya agar benar-benar tidak ditagih.</p>}
                <button type="button" onClick={finish} className="press mt-4 min-h-14 rounded-[13px] bg-[#fff] text-base font-semibold text-[#121216]">Selesai</button>
              </div>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

function Round({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} onClick={onClick} className="orb press size-11 shrink-0">{children}</button>;
}
function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex min-h-12 items-center justify-between gap-3"><dt>{label}</dt><dd className="num text-right font-semibold">{value}</dd></div>;
}

function ReviewCard({ item: { bill, brand, tint, facts }, index, count, ahead, hidden, onBack, onClose, onChoose }: {
  item: { bill: Bill; brand: Brand | undefined; tint: string; facts: ReviewFacts }; index: number; count: number; /** 0 = sedang dibuka, 1 dan 2 = mengintip di bawah */ ahead: number; hidden: boolean;
  onBack?: () => void; onClose: () => void; onChoose: (stop: boolean) => void;
}) {
  const current = ahead === 0;
  const strips = Math.min(2, count - 1 - index); // kartu yang mengintip saat kartu ini terbuka
  const waiting = Math.min(2, count - index + ahead - 1); // strip yang tampil saat ini, dilihat dari kartu terbuka
  const y = ahead <= 0 ? "0px" : ahead > 2 ? "100%" : `calc(100% - ${(waiting - ahead + 1) * STRIP}px - env(safe-area-inset-bottom))`;
  const fade = (i: number) => (current ? { animation: `rise .6s ${EASE} both`, animationDelay: `${180 + i * 80}ms` } : { opacity: 0 });
  return (
    <article
      aria-label={`${bill.name}, ${index + 1} dari ${count}`} inert={!current || hidden}
      className="absolute inset-0 flex flex-col rounded-t-[36px] shadow-[0_-14px_40px_rgba(0,0,0,.35),inset_0_1.5px_1px_-.5px_rgba(255,255,255,.4)] transition-transform duration-[650ms] sm:rounded-[22px]"
      style={{ zIndex: index, transform: `translateY(${y})`, transitionTimingFunction: EASE, background: `radial-gradient(110% 60% at 50% 34%, color-mix(in srgb, ${tint} 96%, #fff), transparent 72%), linear-gradient(${tint}, color-mix(in srgb, ${tint} 62%, #000))` }}
    >
      <header className={clsx("flex items-center gap-3 px-4 transition-[padding] duration-500", current ? "pt-[calc(env(safe-area-inset-top)+1rem)]" : "pt-3")}>
        <BrandLogo brand={brand} name={bill.name} size={44} />
        <div className="min-w-0 flex-1 leading-tight">
          <h2 data-focus tabIndex={-1} className="truncate text-[17px] font-semibold outline-none">{bill.name}</h2>
          <p className="num text-sm">{perCycle(bill)}</p>
        </div>
        {current && <>{onBack && <Round label="Kartu sebelumnya" onClick={onBack}><ChevronLeft size={20} aria-hidden /></Round>}<Round label="Tutup" onClick={onClose}><X size={20} aria-hidden /></Round></>}
      </header>

      <div className="flex min-h-0 flex-1 flex-col justify-center px-6 text-center" style={fade(0)}>
        <p className="font-display text-[clamp(3.2rem,17vw,4.75rem)] font-semibold leading-none tracking-tight">{facts.headline.value}</p>
        <p className="mx-auto mt-2 max-w-72 text-[15px]">{facts.headline.label}</p>
        <Graphic key={String(current)} {...facts.headline} />
      </div>

      <dl className="mx-5 divide-y divide-white/20 text-[15px]">
        <div style={fade(1)}><Row label={facts.paidCount ? `Sudah dibayar, ${facts.paidCount} kali` : "Sudah dibayar"} value={facts.paidCount ? rupiah(facts.paidTotal) : "Belum ada"} /></div>
        {facts.next && <div style={fade(2)}><Row label={facts.next.daysLeft < 0 ? "Belum dibayar" : "Tagihan berikutnya"} value={formatDate(facts.next.date)} /></div>}
        <div style={fade(3)}><Row label="Setahun" value={rupiah(facts.yearly)} /></div>
      </dl>
      <div className="mx-5 mb-4 mt-3 grid grid-cols-2 gap-2.5" style={fade(4)}>
        <button type="button" onClick={() => onChoose(false)} className="press min-h-14 rounded-[13px] bg-black/30 text-[15px] font-semibold shadow-[inset_0_0_0_1px_rgba(255,255,255,.22)]">Pertahankan</button>
        <button type="button" onClick={() => onChoose(true)} className="press min-h-14 rounded-[13px] bg-[#fff] text-[15px] font-semibold text-[#121216]">Jeda</button>
      </div>
      <div className="shrink-0" style={{ height: `calc(${strips * STRIP}px + env(safe-area-inset-bottom))` }} aria-hidden />
    </article>
  );
}

/** Gambar kecil yang bergerak di bawah angka besar */
function Graphic({ graphic, progress }: Pick<ReviewFacts["headline"], "graphic" | "progress">) {
  if (graphic === "blocks") {
    const lit = Math.round(progress * 12);
    return (
      <div className="mx-auto mt-6 flex w-full max-w-72 gap-1.5" aria-hidden>
        {Array.from({ length: 12 }, (_, i) => <span key={i} className={clsx("h-9 flex-1 rounded-md bg-[#fff]", i >= lit && "opacity-25")} style={{ animation: `pop .45s ${EASE} backwards`, animationDelay: `${300 + i * 45}ms` }} />)}
      </div>
    );
  }
  if (graphic === "timeline") {
    const x = 10 + 260 * progress;
    return (
      <svg viewBox="0 0 280 44" className="mx-auto mt-6 w-full max-w-72" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" aria-hidden>
        <path d="M10 28H270" opacity=".3" />
        <path d={`M10 28H${x}`} pathLength={1} strokeDasharray="1" style={{ animation: "draw 1s .3s ease-out backwards" }} />
        {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${10 + i * 20} 37v4`} strokeWidth="2" opacity=".5" />)}
        <circle cx={x} cy="28" r="8" fill="#fff" stroke="none" style={{ transformBox: "fill-box", transformOrigin: "center", animation: `pop .5s 1s ${EASE} backwards` }} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 280 64" className="mx-auto mt-5 w-full max-w-72" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 58H272" opacity=".3" strokeWidth="2" />
      <path d="M8 54C60 52 80 46 112 42S170 34 196 24 250 10 268 8" pathLength={1} strokeDasharray="1" style={{ animation: "draw 1.2s .3s ease-out backwards" }} />
      <circle cx="268" cy="8" r="6" fill="#fff" stroke="none" style={{ transformBox: "fill-box", transformOrigin: "center", animation: `pop .5s 1.3s ${EASE} backwards` }} />
    </svg>
  );
}

/** Warna-warna merek yang dipilih melayang dan bercampur */
function Mesh({ tints, calm }: { tints: string[]; calm: boolean }) {
  const at = (i: number) => tints[i % tints.length];
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#000]" aria-hidden>
      {[["-18%", "-8%"], ["42%", "22%"], ["-24%", "46%"], ["34%", "68%"]].map(([left, top], i) => (
        <span key={i} className="absolute size-[95%] rounded-full blur-[64px]" style={{ left, top, background: i % 2 ? `color-mix(in oklch, ${at(i)}, #3a5cff 45%)` : at(i), opacity: 0.85, animation: `${i % 2 ? "drift-b" : "drift-a"} ${calm ? 14 : 4 + i}s ease-in-out infinite alternate` }} />
      ))}
      <span className="absolute inset-0 bg-black/20" />
    </div>
  );
}

function Gauge({ share, value }: { share: number; value: string }) {
  const arc = "M22 140A118 118 0 0 1 258 140";
  return (
    <div className="relative mx-auto my-4 w-full max-w-[320px]">
      <svg viewBox="0 0 280 156" fill="none" stroke="#fff" strokeWidth="20" strokeLinecap="round" aria-hidden>
        <path d={arc} opacity=".25" />
        {share > 0 && <path d={arc} pathLength={1} strokeDasharray="1 1.2" style={{ strokeDashoffset: 1 - share, animation: "draw 1.5s .25s cubic-bezier(.22,1,.36,1) backwards" }} />}
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="num font-display text-[1.7rem] font-semibold leading-tight">{value}</p>
        <p className="text-sm">hemat setahun, {Math.round(share * 100)}% lebih ringan</p>
      </div>
    </div>
  );
}

/** Geser jempol ke ujung kanan. Papan tombol dan pembaca layar cukup menekan Enter. */
function SlideToConfirm({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [x, setX] = useState(0);
  const [done, setDone] = useState(false);
  const range = () => (track.current?.clientWidth ?? 0) - 64;
  const confirm = () => {
    if (done) return;
    setDone(true);
    setTimeout(onConfirm, 800);
  };
  const end = () => {
    if (start.current === null) return;
    start.current = null;
    if (x >= range() * 0.85) confirm(); else setX(0);
  };
  const free = x === 0 || done;
  return (
    <div ref={track} className="relative mx-auto h-16 overflow-hidden rounded-[15px] bg-white/15 transition-[width] duration-500" style={{ width: done ? 64 : "100%", transitionTimingFunction: EASE }}>
      <span aria-hidden className={clsx("absolute inset-0 grid place-items-center pl-14 pr-4 text-[15px] font-semibold", done && "hidden")} style={{ opacity: 1 - Math.min(1, x / 140) }}>{label}</span>
      <button
        type="button" aria-label={label.replace("Geser untuk menjeda", "Jeda") + " langganan"}
        className={clsx("absolute left-1 top-1 grid size-14 touch-none cursor-grab place-items-center rounded-[13px] bg-[#fff] text-[#121216] active:cursor-grabbing", free && "transition-transform duration-500")}
        style={{ transform: `translateX(${done ? 0 : x}px)` }}
        onPointerDown={(e) => { start.current = e.clientX - x; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (start.current !== null) setX(Math.max(0, Math.min(range(), e.clientX - start.current))); }}
        onPointerUp={end} onPointerCancel={end}
        onClick={(e) => { if (e.detail === 0) confirm(); }}
      >
        {done ? <Check size={26} strokeWidth={3} aria-hidden style={{ animation: `pop .4s .3s ${EASE} backwards` }} /> : <ChevronRight size={26} aria-hidden />}
      </button>
    </div>
  );
}
