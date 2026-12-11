import Link from "next/link";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAccounts, getCategories, getMembers } from "@/lib/queries";
import { formatDate, rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Transaction, type TxnType } from "@/lib/types";
import { Button, ButtonLink, Card, EmptyState, Input, Label, Select } from "@/components/ui";
import { TransactionList } from "./transaction-list";

const PAGE_SIZE = 30;

export type TxnSearchParams = Record<string, string | string[] | undefined>;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v ?? "";
}

export async function TransactionsView({ searchParams, fixedType, basePath }: { searchParams: TxnSearchParams; fixedType?: TxnType; basePath: string }) {
  const supabase = await createClient();
  const [accounts, categories, members] = await Promise.all([getAccounts(), getCategories(), getMembers()]);

  const q = one(searchParams.q).trim().slice(0, 80);
  const type = (fixedType ?? one(searchParams.type)) as TxnType | "";
  const account = one(searchParams.akun);
  const category = one(searchParams.kategori);
  const member = one(searchParams.oleh);
  const from = one(searchParams.dari);
  const to = one(searchParams.sampai);
  const status = one(searchParams.status) || "confirmed";
  const page = Math.max(1, Number(one(searchParams.hal)) || 1);
  const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
  const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

  let query = supabase.from("transactions").select("*", { count: "exact" });
  if (type) query = query.eq("type", type);
  if (status !== "all") query = query.eq("status", status === "cancelled" ? "cancelled" : "confirmed");
  if (isUuid(account)) query = query.or(`account_id.eq.${account},to_account_id.eq.${account}`);
  if (isUuid(category)) query = query.eq("category_id", category);
  if (isUuid(member)) query = query.eq("paid_by", member);
  if (isDate(from)) query = query.gte("occurred_on", from);
  if (isDate(to)) query = query.lte("occurred_on", to);
  if (q) {
    const safe = q.replace(/[%,()*]/g, " ");
    const amountQ = Number(q.replace(/[^\d]/g, ""));
    const matchingCats = categories.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).map((c) => c.id);
    const ors = [`description.ilike.*${safe}*`];
    if (amountQ > 0 && /^[\d.\s]+$/.test(q)) ors.push(`amount.eq.${amountQ}`);
    if (matchingCats.length) ors.push(`category_id.in.(${matchingCats.join(",")})`);
    query = query.or(ors.join(","));
  }

  const { data, count, error } = await query
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const items = (data ?? []) as Transaction[];

  // Total ringkas untuk hasil filter (hanya transaksi terkonfirmasi)
  let totals: { income: number; expense: number } | null = null;
  if (status !== "cancelled") {
    let tq = supabase.from("transactions").select("type, amount").eq("status", "confirmed").neq("type", "transfer");
    if (type) tq = tq.eq("type", type);
    if (isUuid(account)) tq = tq.eq("account_id", account);
    if (isUuid(category)) tq = tq.eq("category_id", category);
    if (isUuid(member)) tq = tq.eq("paid_by", member);
    if (isDate(from)) tq = tq.gte("occurred_on", from);
    if (isDate(to)) tq = tq.lte("occurred_on", to);
    if (!q) {
      const { data: rows } = await tq.limit(10000);
      totals = { income: 0, expense: 0 };
      for (const r of rows ?? []) totals[r.type as "income" | "expense"] += Number(r.amount);
    }
  }

  const catOptions = categories.filter((c) => !type || type === "transfer" || c.kind === type);
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (typeof v === "string" && v && k !== "hal") sp.set(k, v);
    sp.set("hal", String(p));
    return `${basePath}?${sp.toString()}`;
  };

  return (
    <div className="space-y-4">
      <Card>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="search" aria-label="Cari dan saring transaksi">
          <div className="sm:col-span-2">
            <Label htmlFor="q">Cari</Label>
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
              <Input id="q" name="q" defaultValue={q} placeholder="Catatan, kategori, atau nominal" className="pl-10" />
            </div>
          </div>
          {!fixedType && (
            <div>
              <Label htmlFor="type">Jenis</Label>
              <Select id="type" name="type" defaultValue={type}>
                <option value="">Semua</option>
                <option value="income">Pemasukan</option>
                <option value="expense">Pengeluaran</option>
                <option value="transfer">Transfer</option>
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="kategori">Kategori</Label>
            <Select id="kategori" name="kategori" defaultValue={category}>
              <option value="">Semua</option>
              {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}{c.archived_at ? " (arsip)" : ""}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="akun">Akun</Label>
            <Select id="akun" name="akun" defaultValue={account}>
              <option value="">Semua</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="oleh">Oleh</Label>
            <Select id="oleh" name="oleh" defaultValue={member}>
              <option value="">Semua anggota</option>
              {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="dari">Dari tanggal</Label>
            <Input id="dari" name="dari" type="date" defaultValue={from} />
          </div>
          <div>
            <Label htmlFor="sampai">Sampai tanggal</Label>
            <Input id="sampai" name="sampai" type="date" defaultValue={to} />
          </div>
          <div>
            <Label htmlFor="status">Status</Label>
            <Select id="status" name="status" defaultValue={status}>
              <option value="confirmed">Terkonfirmasi</option>
              <option value="cancelled">Dibatalkan</option>
              <option value="all">Semua</option>
            </Select>
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <Button type="submit" className="flex-1">Terapkan</Button>
            <ButtonLink href={basePath} variant="secondary">Reset</ButtonLink>
          </div>
        </form>
      </Card>

      {totals && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {type !== "expense" && (
            <Card className="!p-4"><p className="text-xs text-ink-2">Total pemasukan</p><p className="num font-display text-lg font-bold text-pos">{rupiah(totals.income)}</p></Card>
          )}
          {type !== "income" && (
            <Card className="!p-4"><p className="text-xs text-ink-2">Total pengeluaran</p><p className="num font-display text-lg font-bold text-neg">{rupiah(totals.expense)}</p></Card>
          )}
          {!type && (
            <Card className="!p-4"><p className="text-xs text-ink-2">Selisih</p><p className="num font-display text-lg font-bold">{rupiah(totals.income - totals.expense)}</p></Card>
          )}
        </div>
      )}

      <Card>
        <p className="mb-1 text-sm text-ink-2" aria-live="polite">
          {total} transaksi{isDate(from) || isDate(to) ? ` · ${isDate(from) ? formatDate(from) : "…"} s/d ${isDate(to) ? formatDate(to) : "…"}` : ""}
        </p>
        {error ? (
          <p className="text-sm text-neg">Gagal memuat: {error.message}</p>
        ) : items.length ? (
          <TransactionList items={items} accounts={accounts} categories={categories} members={members} groupByDay />
        ) : (
          <EmptyState title="Tidak ada transaksi" body="Ubah filter atau catat transaksi baru dengan tombol +." />
        )}
        {pages > 1 && (
          <nav aria-label="Halaman" className="mt-3 flex items-center justify-between text-sm">
            {page > 1 ? <Link className="font-semibold text-brand hover:underline" href={qs(page - 1)}>← Sebelumnya</Link> : <span />}
            <span className="text-ink-2">Halaman {page} dari {pages}</span>
            {page < pages ? <Link className="font-semibold text-brand hover:underline" href={qs(page + 1)}>Berikutnya →</Link> : <span />}
          </nav>
        )}
      </Card>
    </div>
  );
}
