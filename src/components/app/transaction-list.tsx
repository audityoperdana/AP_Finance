import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { Amount, Badge } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { memberName } from "@/lib/queries";
import type { Account, Category, Member, Transaction } from "@/lib/types";

export function TransactionList({ items, accounts, categories, members, showDate = true }: { items: Transaction[]; accounts: Account[]; categories: Category[]; members: Member[]; showDate?: boolean }) {
  const acc = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? "—";
  const cat = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "—";
  return (
    <ul className="divide-y divide-line">
      {items.map((t) => {
        const cancelled = t.status === "cancelled";
        const Icon = t.type === "income" ? ArrowDownLeft : t.type === "expense" ? ArrowUpRight : ArrowLeftRight;
        const title = t.type === "transfer" ? `${acc(t.account_id)} → ${acc(t.to_account_id)}` : cat(t.category_id);
        return (
          <li key={t.id}>
            <Link href={`/transaksi/${t.id}`} className="flex items-center gap-3 rounded-xl px-1 py-3 hover:bg-canvas">
              <span
                className={clsx(
                  "grid size-10 shrink-0 place-items-center rounded-xl",
                  t.type === "income" ? "bg-pos-soft text-pos" : t.type === "expense" ? "bg-neg-soft text-neg" : "bg-brand-soft text-brand",
                )}
                aria-hidden
              >
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={clsx("block truncate text-sm font-semibold", cancelled && "text-ink-3 line-through")}>{title}</span>
                <span className="block truncate text-xs text-ink-2">
                  {showDate && <>{formatDate(t.occurred_on)} · </>}
                  {t.type !== "transfer" && <>{acc(t.account_id)} · </>}
                  {memberName(members, t.paid_by ?? t.created_by)}
                  {t.description ? ` · ${t.description}` : ""}
                </span>
              </span>
              <span className="flex flex-col items-end gap-0.5">
                <Amount value={t.amount} sign={t.type} className={clsx("text-sm", cancelled && "opacity-60 line-through")} />
                {cancelled && <Badge>Dibatalkan</Badge>}
              </span>
              <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
