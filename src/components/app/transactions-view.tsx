import Link from "next/link";
import clsx from "clsx";
import { createClient } from "@/lib/supabase/server";
import { getAccounts, getCategories, getMembers } from "@/lib/queries";
import { addMonths, currentMonthKey, monthLabel, monthStart, rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Transaction, type TxnType } from "@/lib/types";
import { Card, EmptyState, Input, Label, Select } from "@/components/ui";
import { FoldTabs } from "@/components/home/fold-tabs";
import { CategoryBreakdown } from "./category-breakdown";
import { TxnFilter } from "./txn-filter";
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

  const typeHref = (t: string) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (typeof v === "string" && v && !["hal", "type", "kategori"].includes(k)) sp.set(k, v);
    if (t) sp.set("type", t);
    return sp.size ? `${basePath}?${sp}` : basePath;
  };
  const used = [category, account, member, from, to, status !== "confirmed" ? status : ""].filter(Boolean).length;
  const filtered = used > 0 || q !== "";

  const filter = (
    <TxnFilter key={JSON.stringify(searchParams)} q={q} active={used} type={fixedType ? undefined : type || undefined} basePath={basePath}>
      <div className="col-span-2 lg:col-span-1">
        <Label htmlFor="kategori">Kategori</Label>
        <Select id="kategori" name="kategori" defaultValue={category}>
          <option value="">Semua</option>
          {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}{c.archived_at ? " (arsip)" : ""}</option>)}
        </Select>
      </div>
      <div className="col-span-2 lg:col-span-1">
        <Label htmlFor="akun">Akun</Label>
        <Select id="akun" name="akun" defaultValue={account}>
          <option value="">Semua</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>)}
        </Select>
      </div>
      <div className="min-w-0"><Label htmlFor="dari">Dari</Label><Input id="dari" name="dari" type="date" defaultValue={from} className="!px-3" /></div>
      <div className="min-w-0"><Label htmlFor="sampai">Sampai</Label><Input id="sampai" name="sampai" type="date" defaultValue={to} className="!px-3" /></div>
      <div className="min-w-0">
        <Label htmlFor="oleh">Oleh</Label>
        <Select id="oleh" name="oleh" defaultValue={member}>
          <option value="">Semua</option>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
        </Select>
      </div>
      <div className="min-w-0">
        <Label htmlFor="status">Status</Label>
        <Select id="status" name="status" defaultValue={status}>
          <option value="confirmed">Tercatat</option>
          <option value="cancelled">Dibatalkan</option>
          <option value="all">Semua</option>
        </Select>
      </div>
    </TxnFilter>
  );

  const list = (
    <>
      {(filtered || total > PAGE_SIZE) && <p className="mb-1 text-sm text-ink-2" aria-live="polite">{total} transaksi</p>}
      {error ? (
        <p className="text-sm text-neg">Gagal memuat: {error.message}</p>
      ) : items.length ? (
        <TransactionList items={items} accounts={accounts} categories={categories} members={members} groupByDay />
      ) : (
        <EmptyState title="Tidak ada transaksi" body={filtered ? "Ubah atau hapus saringannya." : "Catat yang pertama dengan tombol +."} />
      )}
      {pages > 1 && (
        <nav aria-label="Halaman" className="mt-3 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="flex min-h-11 items-center font-semibold text-brand hover:underline" href={qs(page - 1)}>Sebelumnya</Link> : <span />}
          <span className="text-ink-2">Halaman {page} dari {pages}</span>
          {page < pages ? <Link className="flex min-h-11 items-center font-semibold text-brand hover:underline" href={qs(page + 1)}>Berikutnya</Link> : <span />}
        </nav>
      )}
    </>
  );

  // Halaman Pengeluaran dan Pemasukan: total besar, pencarian, lalu dua tab.
  if (fixedType === "expense" || fixedType === "income") {
    const month = currentMonthKey();
    const range = `dari=${monthStart(month)}`;
    const months = await supabase.from("monthly_summary").select("month, income, expense").in("month", [monthStart(month), monthStart(addMonths(month, -1))]);
    const of = (k: string) => Number(months.data?.find((m) => String(m.month).startsWith(k))?.[fixedType] ?? 0);
    const now = of(month), before = of(addMonths(month, -1));
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <Card tile className="!p-5">
          <p className="text-sm">{monthLabel(month)}</p>
          <p className="num font-display mt-0.5 whitespace-nowrap text-[clamp(1.8rem,9vw,2.4rem)] font-semibold leading-tight">{rupiah(now)}</p>
          <p className="mt-1 text-sm">{before ? <><span className="num">{rupiah(Math.abs(now - before))}</span> {now > before ? "lebih banyak" : "lebih sedikit"} dari bulan lalu</> : "Belum ada catatan bulan lalu"}</p>
        </Card>
        {filter}
        {filtered && totals && <p className="px-1 text-sm text-on-canvas-2">Total hasil saringan <span className="num font-semibold text-on-canvas">{rupiah(totals[fixedType])}</span></p>}
        <FoldTabs key={filtered || page > 1 ? "daftar" : "kategori"} initial={filtered || page > 1 ? 1 : 0} label={fixedType === "expense" ? "Rincian pengeluaran" : "Rincian pemasukan"} tabs={[
          { id: "kategori", label: "Per kategori", content: <CategoryBreakdown type={fixedType} hrefOf={(id) => `${basePath}?kategori=${id}&${range}`} /> },
          { id: "transaksi", label: "Transaksi", content: list },
        ]} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {filter}
      <nav aria-label="Jenis transaksi" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 min-[428px]:-mx-5 min-[428px]:px-5 sm:mx-0 sm:px-0">
        {[["", "Semua"], ["expense", "Pengeluaran"], ["income", "Pemasukan"], ["transfer", "Transfer"]].map(([t, label]) => (
          <Link key={t} href={typeHref(t)} aria-current={type === t ? "true" : undefined} className={clsx("press flex min-h-11 shrink-0 items-center rounded-[10px] px-4 text-sm font-semibold", type === t ? "hue-fill" : "glass-dark")}>{label}</Link>
        ))}
      </nav>
      {totals && type !== "transfer" && (
        <dl className="glass grid grid-flow-col auto-cols-fr gap-2 rounded-[14px] px-4 py-3 text-xs text-ink-2 [&_dd]:num [&_dd]:mt-0.5 [&_dd]:truncate [&_dd]:text-[clamp(12px,3.5vw,15px)] [&_dd]:font-semibold [&>div]:min-w-0">
          {type !== "expense" && <div><dt>Masuk</dt><dd className="text-pos">{rupiah(totals.income)}</dd></div>}
          {type !== "income" && <div><dt>Keluar</dt><dd className="text-neg">{rupiah(totals.expense)}</dd></div>}
          {!type && <div><dt>Selisih</dt><dd className="text-ink">{rupiah(totals.income - totals.expense)}</dd></div>}
        </dl>
      )}
      <Card>{list}</Card>
    </div>
  );
}
