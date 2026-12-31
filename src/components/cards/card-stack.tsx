"use client";

import type { Brand } from "@/lib/brands";
import { rupiah } from "@/lib/format";
import type { Account } from "@/lib/types";
import { BankCard } from "./bank-card";

/** Dompet: kartu bertumpuk ke bawah, hanya tepi atasnya (logo, nama, saldo) yang terlihat. Ketuk untuk membuka. */
export function CardStack({ accounts, brands, owners, onOpen }: { accounts: Account[]; brands: Brand[]; owners: Record<string, string>; onOpen: (id: string) => void }) {
  return (
    <ul aria-label="Tumpukan kartu" className="mx-auto w-full max-w-[420px]">
      {accounts.map((a, i) => {
        const amount = rupiah(a.is_liability ? Math.max(0, -a.balance) : a.balance);
        return (
          // 63,05% = tinggi kartu terhadap lebarnya; 84px = bagian yang tetap terlihat
          <li key={a.id} className="relative" style={{ marginTop: i ? "calc(-63.05% + 84px)" : 0, animation: "rise .5s cubic-bezier(.22,1,.36,1) both", animationDelay: `${i * 55}ms` }}>
            <button type="button" onClick={() => onOpen(a.id)} aria-label={`Buka ${a.name}, ${a.is_liability ? "utang" : "saldo"} ${amount}`} className="block w-full rounded-[22px] text-left transition-transform duration-300 hover:-translate-y-2">
              <BankCard
                account={a} brand={brands.find((b) => b.slug === a.brand)} holder={a.owner_user_id ? owners[a.owner_user_id] : "Bersama"}
                corner={<><span className="block truncate">{a.is_liability ? `Utang ${a.name}` : a.name}</span><span className="num block text-[17px] font-semibold">{amount}</span></>}
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
