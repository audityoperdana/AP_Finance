"use client";

import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Banknote, CreditCard, Landmark, PiggyBank, Plus, Smartphone, Wallet } from "lucide-react";
import { IconTile, ListGroup, RowContent, Sheet, SwipeRow } from "@/components/ios";
import { Alert } from "@/components/ui";
import { setAccountArchived } from "@/app/(app)/actions";
import { rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Account, type AccountKind, type Member } from "@/lib/types";
import { BrandLogo } from "@/components/brand/brand-logo";
import type { Brand } from "@/lib/brands";
import { AccountForm } from "./forms";

const KIND_ICON: Record<AccountKind, { icon: typeof Wallet; fg: string; bg: string }> = {
  cash: { icon: Banknote, fg: "#ffffff", bg: "#0b8a4b" },
  bank: { icon: Landmark, fg: "#ffffff", bg: "#2f54eb" },
  e_wallet: { icon: Smartphone, fg: "#ffffff", bg: "#0880a8" },
  savings: { icon: PiggyBank, fg: "#ffffff", bg: "#0b8a4b" },
  credit_card: { icon: CreditCard, fg: "#ffffff", bg: "#c2570c" },
  loan: { icon: Landmark, fg: "#ffffff", bg: "#c2570c" },
};

export function AccountList({ accounts, brands, members, isAdmin, ownerNames }: { accounts: Account[]; brands: Brand[]; members: Member[]; isAdmin: boolean; ownerNames: Record<string, string> }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const toggleArchive = (a: Account) => {
    const fd = new FormData();
    fd.set("id", a.id);
    fd.set("archive", a.archived_at ? "0" : "1");
    startTransition(async () => {
      const res = await setAccountArchived(undefined, fd);
      setError(res?.error ?? null);
    });
  };

  return (
    <>
      {error && <div className="mb-3"><Alert tone="neg">{error}</Alert></div>}
      <ListGroup>
        {accounts.map((a) => {
          const k = KIND_ICON[a.kind];
          const brand = a.brand ? brands.find((b) => b.slug === a.brand) : undefined;
          const value = a.is_liability
            ? <span className="text-warn">{rupiah(Math.max(0, -a.balance))}</span>
            : <span className={a.balance < 0 ? "text-neg" : "text-ink"}>{rupiah(a.balance)}</span>;
          const subtitle = [ACCOUNT_KIND_LABEL[a.kind], a.owner_user_id ? ownerNames[a.owner_user_id] ?? "Anggota" : "Bersama", a.archived_at ? "Diarsipkan" : null,
            a.kind === "credit_card" && a.credit_limit ? `sisa limit ${rupiah(a.credit_limit + Math.min(0, a.balance))}` : null].filter(Boolean).join(" · ");
          const content = <RowContent icon={brand ? <BrandLogo brand={brand} size={30} /> : <IconTile icon={k.icon} fg={k.fg} bg={k.bg} />} title={a.name} subtitle={subtitle} value={value} muted={!!a.archived_at} />;
          return isAdmin ? (
            <SwipeRow key={a.id} label={a.name} actions={[a.archived_at
              ? { label: "Aktifkan", icon: ArchiveRestore, tone: "archive", onAction: () => toggleArchive(a) }
              : { label: "Arsipkan", icon: Archive, tone: "archive", onAction: () => toggleArchive(a) }]}>
              {content}
            </SwipeRow>
          ) : <li key={a.id}>{content}</li>;
        })}
        {isAdmin && (
          <li>
            <button type="button" onClick={() => setAdding(true)} className="flex min-h-[52px] w-full items-center gap-3.5 pl-4 text-[15px] font-semibold text-brand">
              <span className="grid size-[30px] place-items-center rounded-[7px] bg-brand text-white" aria-hidden><Plus size={18} /></span>
              Tambah akun
            </button>
          </li>
        )}
      </ListGroup>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Akun baru">
        <div className="pt-2"><AccountForm members={members} brands={brands} onSaved={() => setAdding(false)} /></div>
      </Sheet>
    </>
  );
}
