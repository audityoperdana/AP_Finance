import type { ReactNode } from "react";
import clsx from "clsx";
import { Nfc } from "lucide-react";
import { LogoPlate, NetworkPlate } from "@/components/brand/brand-logo";
import { cardTheme, type Brand, type CardPattern } from "@/lib/brands";
import { artUrl, cardArt } from "@/lib/card-art";
import type { Account, AccountKind } from "@/lib/types";

export const CARD_TYPE: Partial<Record<AccountKind, string>> = { bank: "Debit", savings: "Tabungan", credit_card: "Kartu kredit", e_wallet: "Dompet digital" };

/** Garis halus di permukaan kartu, seperti cetakan pengaman pada kartu asli. */
const PATTERN: Record<CardPattern, ReactNode> = {
  waves: Array.from({ length: 9 }, (_, i) => <path key={i} d={`M-10 ${70 + i * 15}C80 ${20 + i * 15} 180 ${150 + i * 9} 350 ${40 + i * 13}`} />),
  rings: Array.from({ length: 8 }, (_, i) => <circle key={i} cx="285" cy="40" r={30 + i * 24} />),
  facets: Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${130 + i * 26} -5L${40 + i * 38} 220`} />),
  arcs: Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx="170" cy="270" rx={110 + i * 26} ry={90 + i * 24} />),
};

function Chip() {
  return (
    <svg width="40" height="30" viewBox="0 0 40 30" aria-hidden>
      <rect x=".5" y=".5" width="39" height="29" rx="6" fill="#dcc48a" stroke="#8d7437" />
      <path d="M0 10.5h13v9H0M40 10.5H27v9h13M13 .5v29M27 .5v29M13 15h14" fill="none" stroke="#8d7437" />
    </svg>
  );
}

export type CardAccount = Pick<Account, "name" | "kind" | "brand" | "last4" | "card_network" | "card_theme">;

/** Gelap di bawah supaya teks putih terbaca di atas gambar apa pun (>= 4,5:1). */
const SCRIM = "linear-gradient(180deg, rgba(0,0,0,.12) 0%, rgba(0,0,0,.05) 34%, rgba(0,0,0,.64) 60%, rgba(0,0,0,.78) 100%)";

/** Muka kartu ATM (rasio ISO 85,6 × 54 mm), bergambar atau berwarna. Murni tampilan, bisa dipakai di mana saja. */
export function BankCard({ account, brand, holder }: { account: CardAccount; brand: Brand | undefined; holder?: string }) {
  const theme = cardTheme(brand, account.card_theme);
  const art = cardArt(account.card_theme, account.brand, account.name);
  const ink = art || theme.ink === "light" ? "#ffffff" : "#1d1503";
  const bankName = brand?.name ?? account.name;
  return (
    <div className="@container relative isolate aspect-[1.586] w-full select-none overflow-hidden rounded-[22px] shadow-[inset_0_1.5px_1px_-.5px_rgba(255,255,255,.65),inset_0_-1.5px_1px_-.5px_rgba(255,255,255,.28),0_20px_44px_-8px_rgba(4,12,32,.55)]" style={{ background: art ? `${SCRIM}, url(${artUrl(art)}) center / cover ${theme.to}` : `radial-gradient(60% 70% at 0% 0%, rgba(255,255,255,.16), transparent 70%), linear-gradient(135deg, ${theme.from}, ${theme.to})`, color: ink }}>
      {!art && <svg className="absolute inset-0 -z-10 size-full" viewBox="0 0 340 214" preserveAspectRatio="xMidYMid slice" fill="none" stroke={ink} strokeOpacity=".09" aria-hidden>{PATTERN[theme.pattern]}</svg>}
      <div className={clsx("flex h-full flex-col p-[5.5cqw]", art ? "gap-[2.5cqw]" : "justify-between")}>
        <div className="flex items-start justify-between gap-3">
          <LogoPlate src={brand?.logo ?? null} name={bankName} />
          <p className={clsx("min-w-0 text-right text-[13px] leading-tight", art && "rounded-[10px] bg-black/60 px-2.5 py-1")}>
            <span className="block truncate font-semibold">{bankName}</span><span className="block">{CARD_TYPE[account.kind]}</span>
          </p>
        </div>
        <div className={clsx(art && "mt-auto flex items-center gap-3")}>
          {account.kind !== "e_wallet" && <div className={clsx("flex items-center gap-2", !art && "mb-2")}><Chip />{!art && <Nfc size={20} aria-hidden />}</div>}
          <p className="num whitespace-nowrap font-medium tracking-[.08em]" style={{ fontSize: "clamp(14px, 5.6cqw, 20px)" }}>
            <span className="sr-only">{account.last4 ? `Nomor berakhiran ${account.last4}` : "Nomor belum diisi"}</span>
            <span aria-hidden>{art || account.kind === "e_wallet" ? "••••" : "••••  ••••  ••••"}{"  "}{account.last4 ?? "••••"}</span>
          </p>
        </div>
        <div className="flex min-h-7 items-end justify-between gap-3">
          <p className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-semibold">{account.name}</span>
            {holder && <span className="block truncate text-xs">{holder}</span>}
          </p>
          {account.card_network && <NetworkPlate network={account.card_network} />}
        </div>
      </div>
    </div>
  );
}
