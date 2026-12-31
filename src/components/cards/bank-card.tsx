import type { ReactNode } from "react";
import { Nfc } from "lucide-react";
import { LogoPlate, NetworkPlate } from "@/components/brand/brand-logo";
import { cardTheme, type Brand, type CardPattern } from "@/lib/brands";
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

/** Muka kartu ATM (rasio ISO 85,6 × 54 mm). Murni tampilan, bisa dipakai di mana saja. */
export function BankCard({ account, brand, holder, corner }: { account: CardAccount; brand: Brand | undefined; holder?: string; /** Isi pojok kanan atas, menggantikan nama bank */ corner?: ReactNode }) {
  const theme = cardTheme(brand, account.card_theme);
  const ink = theme.ink === "light" ? "#ffffff" : "#1d1503";
  const bankName = brand?.name ?? account.name;
  return (
    <div className="@container relative isolate aspect-[1.586] w-full select-none overflow-hidden rounded-[22px] shadow-[inset_0_1.5px_1px_-.5px_rgba(255,255,255,.65),inset_0_-1.5px_1px_-.5px_rgba(255,255,255,.28),0_20px_44px_-8px_rgba(4,12,32,.55)]" style={{ background: `radial-gradient(60% 70% at 0% 0%, rgba(255,255,255,.16), transparent 70%), linear-gradient(135deg, ${theme.from}, ${theme.to})`, color: ink }}>
      <svg className="absolute inset-0 -z-10 size-full" viewBox="0 0 340 214" preserveAspectRatio="xMidYMid slice" fill="none" stroke={ink} strokeOpacity=".09" aria-hidden>{PATTERN[theme.pattern]}</svg>
      <div className="flex h-full flex-col justify-between p-[5.5cqw]">
        <div className="flex items-start justify-between gap-3">
          <LogoPlate src={brand?.logo ?? null} name={bankName} />
          <p className="min-w-0 text-right text-[13px] leading-tight">
            {corner ?? <><span className="block truncate font-semibold">{bankName}</span><span className="block">{CARD_TYPE[account.kind]}</span></>}
          </p>
        </div>
        <div>
          {account.kind !== "e_wallet" && <div className="mb-2 flex items-center gap-2"><Chip /><Nfc size={20} aria-hidden /></div>}
          <p className="num whitespace-nowrap font-medium tracking-[.08em]" style={{ fontSize: "clamp(14px, 5.6cqw, 20px)" }}>
            <span className="sr-only">{account.last4 ? `Nomor berakhiran ${account.last4}` : "Nomor belum diisi"}</span>
            <span aria-hidden>{account.kind === "e_wallet" ? "••••" : "••••  ••••  ••••"}{"  "}{account.last4 ?? "••••"}</span>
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
