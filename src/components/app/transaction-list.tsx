import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { Amount, Badge } from "@/components/ui";
import { formatDate, rupiah, todayJakarta } from "@/lib/format";
import { categoryIcon, groupTone } from "@/lib/category-icons";
import { memberName } from "@/lib/queries";
import type { Account, Category, Member, Transaction } from "@/lib/types";

const WEEKDAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function dayLabel(iso: string) {
  const today = todayJakarta();
  const y = new Date(`${today}T00:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  if (iso === today) return "Hari ini";
  if (iso === y.toISOString().slice(0, 10)) return "Kemarin";
  return `${WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]}, ${formatDate(iso)}`;
}

export function TransactionList({ items, accounts, categories, members, showDate = true, groupByDay = false }: { items: Transaction[]; accounts: Account[]; categories: Category[]; members: Member[]; showDate?: boolean; groupByDay?: boolean }) {
  if (groupByDay) {
    const days = new Map<string, Transaction[]>();
    for (const t of items) days.set(t.occurred_on, [...(days.get(t.occurred_on) ?? []), t]);
    return (
      <div className="space-y-4">
        {[...days.entries()].map(([day, list]) => {
          const out = list.filter((t) => t.status === "confirmed" && t.type === "expense").reduce((s, t) => s + t.amount, 0);
          const inn = list.filter((t) => t.status === "confirmed" && t.type === "income").reduce((s, t) => s + t.amount, 0);
          return (
            <section key={day} aria-label={dayLabel(day)}>
              <div className="flex items-center justify-between gap-2 border-b border-line py-2">
                <h3 className="text-sm font-bold text-ink">{dayLabel(day)}</h3>
                <p className="num text-xs text-ink-2">
                  {inn > 0 && <span className="text-pos">+{rupiah(inn)}</span>}
                  {inn > 0 && out > 0 && " · "}
                  {out > 0 && <span className="text-neg">−{rupiah(out)}</span>}
                </p>
              </div>
              <TransactionList items={list} accounts={accounts} categories={categories} members={members} showDate={false} />
            </section>
          );
        })}
      </div>
    );
  }
  const acc = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? "—";
  const cat = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "—";
  return (
    <ul className="divide-y divide-line">
      {items.map((t) => {
        const cancelled = t.status === "cancelled";
        const c = categories.find((x) => x.id === t.category_id);
        const Icon = t.type === "transfer" ? ArrowLeftRight : c ? categoryIcon(c.name, c.group_name) : t.type === "income" ? ArrowDownLeft : ArrowUpRight;
        const tone = t.type === "transfer" ? { fg: "#1e3a8a", bg: "#e8eefb" } : groupTone(c?.group_name);
        const title = t.type === "transfer" ? `${acc(t.account_id)} → ${acc(t.to_account_id)}` : cat(t.category_id);
        return (
          <li key={t.id}>
            <Link href={`/transaksi/${t.id}`} className="flex items-center gap-3 rounded-xl px-1 py-3 hover:bg-canvas">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: tone.bg, color: tone.fg }} aria-hidden>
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
