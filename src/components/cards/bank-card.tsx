/* eslint-disable @next/next/no-img-element -- foto kartu sudah diperkecil di perangkat dan dijaga hak akses; next/image tidak menambah apa-apa */
import { LogoPlate, NetworkPlate } from "@/components/brand/brand-logo";
import { cardTheme, type Brand } from "@/lib/brands";
import { groupDigits } from "@/lib/card-format";
import type { CardNumber } from "@/lib/card-crypto";
import type { Account, AccountKind } from "@/lib/types";

export const CARD_TYPE: Partial<Record<AccountKind, string>> = { bank: "Debit", savings: "Tabungan", credit_card: "Kartu kredit", e_wallet: "Dompet digital", cash: "Uang tunai", loan: "Pinjaman" };

export type CardAccount = Pick<Account, "name" | "kind" | "brand" | "last4" | "card_network" | "card_theme"> & { photo?: string | null };

/** Muka kartu: satu warna lembut dengan bidang miring tipis, nama di kiri atas, nomor di kiri bawah. Murni tampilan. */
export function BankCard({ account, brand, aside, full }: { account: CardAccount; brand: Brand | undefined; aside?: string; /** Nomor lengkap yang sedang dibuka atau diketik */ full?: CardNumber | null }) {
  const theme = cardTheme(brand, account.card_theme);
  const light = Boolean(account.photo) || theme.ink === "light";
  return (
    <div
      className="@container relative isolate aspect-[1.586] w-full select-none overflow-hidden rounded-[20px]"
      style={{
        background: `linear-gradient(118deg, ${theme.from} 8%, color-mix(in srgb, ${theme.from} 45%, ${theme.to}))`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,.34), 0 22px 34px -18px color-mix(in srgb, ${theme.from} 70%, transparent)`,
        color: light ? "#fff" : "#1d1503",
      }}
    >
      {account.photo ? (
        <>
          <img src={account.photo} alt="" draggable={false} className="absolute inset-0 -z-20 size-full object-cover" />
          {/* Gelap di atas dan bawah supaya tulisan putih terbaca di atas foto apa pun */}
          <span aria-hidden className="absolute inset-0 -z-10" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.66) 0%, rgba(0,0,0,.58) 30%, rgba(0,0,0,.1) 48%, rgba(0,0,0,.1) 58%, rgba(0,0,0,.66) 82%)" }} />
        </>
      ) : (
        <svg aria-hidden viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 -z-10 size-full">
          <path d="M150 0H236L96 214H10Z" fill="#fff" opacity={light ? 0.035 : 0.2} />
          <path d="M236 0H340V34L222 214H96Z" fill="#000" opacity={light ? 0.1 : 0.035} />
          <path d="M340 34V214H222Z" fill="#fff" opacity={light ? 0.035 : 0.16} />
        </svg>
      )}
      <div className="flex h-full flex-col justify-between p-[5.5cqw]">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 leading-tight">
            <span className="block truncate text-[17px] font-semibold">{account.name}</span>
            <span className="num mt-0.5 block truncate text-[13px]">{aside ?? CARD_TYPE[account.kind]}</span>
          </p>
          {brand && <LogoPlate src={brand.logo} name={brand.name} height={30} maxWidth={78} />}
        </div>
        <div className="flex min-h-7 items-end justify-between gap-3">
          {full ? (
            <div className="min-w-0">
              <p className="num whitespace-nowrap text-[clamp(11px,5.1cqw,17px)] font-semibold tracking-[.04em]">{groupDigits(full.number) || "•••• •••• •••• ••••"}</p>
              <p className="num mt-0.5 text-[12px] font-medium">Berlaku s.d. {full.expiry || "••/••"}{full.cvv && <span className="ml-3">CVV {full.cvv}</span>}</p>
            </div>
          ) : <p className="num whitespace-nowrap text-[17px] font-medium tracking-[.06em]">
            <span className="sr-only">{account.last4 ? `Nomor berakhiran ${account.last4}` : "Nomor belum diisi"}</span>
            {account.last4 && <span aria-hidden>•••• {account.last4}</span>}
          </p>}
          {account.card_network && <NetworkPlate network={account.card_network} />}
        </div>
      </div>
    </div>
  );
}
