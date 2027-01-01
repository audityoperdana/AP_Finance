"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { LogoPlate, NetworkPlate } from "@/components/brand/brand-logo";
import { cardTheme, type Brand } from "@/lib/brands";
import { artUrl, cardArt } from "@/lib/card-art";
import { rupiah } from "@/lib/format";
import type { Account } from "@/lib/types";
import s from "./card-wallet.module.css";

/**
 * Dompet kulit berisi semua kartu. Terbuka sendiri saat halaman dibuka.
 * Sentuh: ketuk kartu untuk mengangkatnya, ketuk lagi untuk menurunkan, tombol di saku membuka detail.
 * Mouse dan keyboard: arahkan atau fokus untuk mengangkat, klik atau Enter untuk membuka detail.
 */
export function CardWallet({ accounts, brands, label, onOpen }: { accounts: Account[]; brands: Brand[]; /** Tulisan di saku */ label: string; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [upId, setUpId] = useState<string | null>(null);
  const byTouch = useRef(false);
  const n = accounts.length;
  const up = open ? accounts.find((a) => a.id === upId) : undefined;

  useEffect(() => { const t = setTimeout(() => setOpen(true), 450); return () => clearTimeout(t); }, []);

  // Di ponsel, dompet dengan banyak kartu bisa lebih tinggi dari layar: pastikan tombol detail terlihat.
  const detail = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (upId && byTouch.current) detail.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [upId]);

  const lift = (id: string) => { setOpen(true); setUpId(id); };
  const click = (id: string, keyboard: boolean) => {
    if (keyboard || !byTouch.current) return onOpen(id);
    if (!open) return setOpen(true);
    setUpId(up?.id === id ? null : id);
  };

  return (
    <div className={s.frame}>
      <div className={s.wallet} data-open={open || undefined} style={{ "--n": n, "--peek": `${Math.min(11, 60 / n)}px`, "--step": n > 5 ? "46px" : "50px" } as CSSProperties}>
        <div className={s.inner} aria-hidden />
        <ul aria-label="Kartu di dompet">
          {accounts.map((a, i) => {
            const brand = brands.find((b) => b.slug === a.brand);
            const theme = cardTheme(brand, a.card_theme);
            const art = cardArt(a.card_theme, a.brand, a.name);
            const kind = a.is_liability ? "Utang" : "Saldo";
            const amount = rupiah(a.is_liability ? Math.max(0, -a.balance) : a.balance);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  className={s.card}
                  data-up={up?.id === a.id || undefined}
                  data-art={art ?? undefined}
                  aria-label={`Buka ${a.name}${a.last4 ? `, berakhiran ${a.last4}` : ""}, ${kind.toLowerCase()} ${amount}`}
                  style={{ "--k": n - 1 - i, "--c1": theme.from, "--c2": theme.to, ...(art && { "--art": `url(${artUrl(art)})` }), color: art || theme.ink === "light" ? "#ffffff" : "#1d1503" } as CSSProperties}
                  onPointerDown={(e) => { byTouch.current = e.pointerType !== "mouse"; }}
                  onPointerEnter={(e) => { if (e.pointerType === "mouse") lift(a.id); }}
                  onPointerLeave={(e) => { if (e.pointerType === "mouse") setUpId(null); }}
                  onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) lift(a.id); }}
                  onClick={(e) => click(a.id, e.detail === 0)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {brand && <LogoPlate src={brand.logo} name={brand.name} height={28} maxWidth={60} />}
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold"><span className={s.tag}>{a.name}</span></span>
                    {a.last4 && <span className={`${s.tag} shrink-0 text-[13px]`}><span className="num">•• {a.last4}</span></span>}
                  </span>
                  {a.kind === "e_wallet" ? <i /> : <i className={s.chip} />}
                  <span className={s.balance}>
                    <span className="min-w-0"><span className="block text-xs">{kind}</span><span className="num font-display block whitespace-nowrap text-[clamp(20px,6.4cqw,26px)] font-semibold leading-tight tracking-tight">{amount}</span></span>
                    {a.card_network && <NetworkPlate network={a.card_network} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className={s.pocket} aria-hidden>
          <svg viewBox="0 0 440 250" preserveAspectRatio="none">
            <defs>
              <linearGradient id="ocw-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: "var(--leather-1)" }} /><stop offset="1" style={{ stopColor: "var(--leather-2)" }} /></linearGradient>
              <filter id="ocw-n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" /><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .5 0" /><feComposite in2="SourceGraphic" operator="in" /><feBlend in2="SourceGraphic" mode="multiply" /></filter>
            </defs>
            <path filter="url(#ocw-n)" fill="url(#ocw-l)" d="M0 26Q0 0 26 0H168C186 0 192 30 220 30S254 0 272 0H414Q440 0 440 26V224Q440 250 414 250H26Q0 250 0 224Z" />
            <path fill="none" style={{ stroke: "var(--h-text)" }} strokeOpacity=".6" strokeWidth="1.6" strokeDasharray="6 5" d="M12 30Q12 12 30 12H164C182 12 190 42 220 42S258 12 276 12H410Q428 12 428 30V220Q428 238 410 238H30Q12 238 12 220Z" />
          </svg>
        </div>
        <div className={s.front}>
          <button type="button" className={s.toggle} aria-expanded={open} aria-label={up ? `Masukkan ${up.name} ke dompet` : open ? "Tutup dompet" : "Buka dompet"} onClick={() => (up ? setUpId(null) : setOpen(!open))} />
          {up ? (
            <button ref={detail} type="button" onClick={() => onOpen(up.id)} className={`${s.detail} press pointer-events-auto relative inline-flex min-h-11 max-w-full items-center gap-1 rounded-full bg-[#ffffff] pl-5 pr-3.5 text-sm font-semibold text-[#121216]`}>
              <span className="truncate">Lihat detail {up.name}</span><ChevronRight size={18} className="shrink-0" aria-hidden />
            </button>
          ) : (
            <p className="flex min-h-11 items-center text-sm" aria-hidden>{open ? "Pilih kartu untuk melihat saldo" : "Ketuk untuk membuka"}</p>
          )}
          <p className={`${s.name} font-display max-w-full truncate`} aria-hidden>{label}</p>
        </div>
      </div>
    </div>
  );
}
