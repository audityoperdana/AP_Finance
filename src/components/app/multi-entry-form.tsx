"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import clsx from "clsx";
import { Camera, CircleAlert, CircleCheck, Info, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { createTransactionsBatch, type ActionResult } from "@/app/(app)/actions";
import { formatNumber, parseRupiahInput, rupiah, todayJakarta } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Account, type Category } from "@/lib/types";

type EntryType = "expense" | "income";
interface Row { key: string; type: EntryType; amount: string; categoryId: string; description: string }
export interface ScanResult { merchant: string | null; date: string | null; entries: { type: EntryType; amount: number; description: string; category: string | null }[] }

const LAST_ACCOUNT_KEY = "kk:last-account";
const newRow = (type: EntryType = "expense"): Row => ({ key: crypto.randomUUID(), type, amount: "", categoryId: "", description: "" });

const cellCls = "block w-full min-h-11 bg-transparent text-[15px] text-ink placeholder:text-ink-2/70 focus:outline-none";

export function MultiEntryForm({ accounts, categories, onSaved, scan, autoScan, scanEnabled = true }: { accounts: Account[]; categories: Category[]; onSaved?: () => void; scan?: ScanResult | null; autoScan?: boolean; scanEnabled?: boolean }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(createTransactionsBatch, undefined);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
  const activeCats = useMemo(() => categories.filter((c) => !c.archived_at), [categories]);
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(todayJakarta());
  const [rows, setRows] = useState<Row[]>(() => [newRow(), newRow()]);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (accountId) return;
    const last = localStorage.getItem(LAST_ACCOUNT_KEY);
    const pick = activeAccounts.find((a) => a.id === last) ?? activeAccounts.find((a) => a.kind === "cash" || a.kind === "bank") ?? activeAccounts[0];
    if (pick) setAccountId(pick.id);
  }, [activeAccounts, accountId]);

  useEffect(() => {
    if (state?.ok) {
      localStorage.setItem(LAST_ACCOUNT_KEY, accountId);
      setRows([newRow(), newRow()]);
      setScanNote(null);
      onSaved?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const applyScan = (res: ScanResult) => {
    const byName = (type: EntryType, name: string | null) => activeCats.find((c) => c.kind === type && name && c.name.toLowerCase() === name.toLowerCase())?.id ?? "";
    setRows(res.entries.map((e) => ({ key: crypto.randomUUID(), type: e.type, amount: formatNumber(e.amount), categoryId: byName(e.type, e.category), description: e.description })));
    if (res.date) setDate(res.date);
    setScanNote(`${res.entries.length} transaksi terbaca${res.merchant ? ` dari ${res.merchant}` : ""}. Periksa dulu sebelum menyimpan.`);
  };

  useEffect(() => {
    if (scan) applyScan(scan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan]);

  const onPickImage = async (file: File | undefined) => {
    if (!file) return;
    setScanError(null);
    setScanning(true);
    try {
      const fd = new FormData();
      fd.set("gambar", file);
      const res = await fetch("/api/pindai", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({ error: "Pemindai tidak merespons." }));
      if (!res.ok) setScanError(json.error ?? "Gagal memindai.");
      else applyScan(json as ScanResult);
    } catch {
      setScanError("Tidak ada koneksi. Coba lagi.");
    } finally {
      setScanning(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const filled = rows.filter((r) => parseRupiahInput(r.amount) > 0);
  const totals = filled.reduce((t, r) => ({ ...t, [r.type]: t[r.type] + parseRupiahInput(r.amount) }), { income: 0, expense: 0 });
  const missingCat = filled.some((r) => !r.categoryId);

  const payload = JSON.stringify({
    occurred_on: date,
    account_id: accountId,
    entries: filled.map((r) => ({ client_request_id: r.key, type: r.type, amount: parseRupiahInput(r.amount), category_id: r.categoryId, description: r.description })),
  });

  if (activeAccounts.length === 0) {
    return <Alert tone="warn" title="Belum ada akun">Tambahkan akun di menu Pengaturan sebelum mencatat transaksi.</Alert>;
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="payload" value={payload} />

      {/* Pindai struk */}
      {scanEnabled ? (
        <>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onPickImage(e.target.files?.[0])} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={scanning}
            className={clsx("flex min-h-16 w-full items-center gap-3.5 rounded-[14px] bg-brand px-4 py-3 text-left text-white disabled:opacity-80", autoScan && "ring-4 ring-brand/25")}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-[8px] bg-white/15" aria-hidden>
              {scanning ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[15px] font-semibold">{scanning ? "Membaca gambar…" : "Pindai struk atau layar"}</span>
              <span className="mt-0.5 block text-[13px] text-white/85">Nota, bukti transfer, atau m-banking</span>
            </span>
          </button>
        </>
      ) : (
        <InlineNote icon="info">Pindai struk belum aktif. Admin bisa menyalakannya dengan menambahkan kunci AI di pengaturan Vercel.</InlineNote>
      )}
      {scanError && <InlineNote icon="error">{scanError}</InlineNote>}
      {scanNote && <InlineNote icon="ok">{scanNote}</InlineNote>}

      {/* Akun & tanggal untuk semua baris */}
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className="flex min-h-[52px] items-center gap-3 px-4">
          <label htmlFor="multi-account" className="w-20 shrink-0 text-[15px]">Akun</label>
          <select id="multi-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={clsx(cellCls, "text-right")} required>
            {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND_LABEL[a.kind]})</option>)}
          </select>
        </li>
        <li className="flex min-h-[52px] items-center gap-3 px-4">
          <label htmlFor="multi-date" className="w-20 shrink-0 text-[15px]">Tanggal</label>
          <input id="multi-date" type="date" value={date} max={todayJakarta()} onChange={(e) => setDate(e.target.value)} className={cellCls} required />
        </li>
      </ul>

      {/* Baris transaksi */}
      <ol className="space-y-2" aria-label="Daftar transaksi">
        {rows.map((r, i) => {
          const cats = activeCats.filter((c) => c.kind === r.type);
          return (
            <li key={r.key} className="overflow-hidden rounded-[14px] bg-white">
              <div className="flex items-center gap-2 pl-2 pr-1">
                <button
                  type="button"
                  onClick={() => update(r.key, { type: r.type === "expense" ? "income" : "expense", categoryId: "" })}
                  className={clsx("grid size-11 shrink-0 place-items-center rounded-[10px]", r.type === "expense" ? "text-neg" : "text-pos")}
                  aria-label={`Baris ${i + 1}: ${r.type === "expense" ? "pengeluaran" : "pemasukan"}. Ketuk untuk mengganti.`}
                >
                  <span className={clsx("grid size-7 place-items-center rounded-[6px]", r.type === "expense" ? "bg-neg-soft" : "bg-pos-soft")}>
                    {r.type === "expense" ? <Minus size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
                  </span>
                </button>
                <span className="text-[15px] text-ink-2" aria-hidden>Rp</span>
                <input
                  aria-label={`Nominal baris ${i + 1}`}
                  inputMode="numeric"
                  value={r.amount}
                  onChange={(e) => { const n = parseRupiahInput(e.target.value); update(r.key, { amount: n ? formatNumber(n) : "" }); }}
                  placeholder="0"
                  className={clsx(cellCls, "num flex-1 font-semibold")}
                />
                <button type="button" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [newRow()]))} className="grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-ink/5" aria-label={`Hapus baris ${i + 1}`}>
                  <Trash2 size={18} aria-hidden />
                </button>
              </div>
              <div className="grid grid-cols-2 border-t border-ink/10">
                <select aria-label={`Kategori baris ${i + 1}`} value={r.categoryId} onChange={(e) => update(r.key, { categoryId: e.target.value })} className={clsx(cellCls, "px-4", !r.categoryId && "text-ink-2")}>
                  <option value="">Kategori…</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <input aria-label={`Catatan baris ${i + 1}`} value={r.description} maxLength={280} onChange={(e) => update(r.key, { description: e.target.value })} placeholder="Catatan" className={clsx(cellCls, "border-l border-ink/10 px-4")} />
              </div>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={() => setRows((rs) => [...rs, newRow(rs[rs.length - 1]?.type)])} className="flex min-h-11 items-center gap-2 px-1 text-[15px] font-semibold text-brand">
        <Plus size={18} aria-hidden /> Tambah baris
      </button>

      <div className="flex items-center justify-between gap-3 rounded-[14px] bg-white px-4 py-3 text-sm">
        <span className="num text-pos">Masuk {rupiah(totals.income)}</span>
        <span className="num text-neg">Keluar {rupiah(totals.expense)}</span>
      </div>

      {missingCat && <p className="text-sm text-warn">Pilih kategori untuk setiap baris yang berisi nominal.</p>}
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      {state?.ok && <Alert tone="pos">{state.message}</Alert>}
      <Button type="submit" className="w-full" disabled={pending || filled.length === 0 || missingCat || !accountId}>
        {pending ? "Menyimpan…" : filled.length ? `Simpan ${filled.length} transaksi` : "Isi minimal satu nominal"}
      </Button>
    </form>
  );
}

/** Catatan kecil gaya iOS: ikon + teks abu-abu, tanpa kotak berwarna. */
function InlineNote({ icon, children }: { icon: "info" | "error" | "ok"; children: ReactNode }) {
  const Icon = icon === "error" ? CircleAlert : icon === "ok" ? CircleCheck : Info;
  return (
    <p role={icon === "error" ? "alert" : "status"} className="flex items-start gap-2 px-1 text-[13px] leading-snug text-ink-2">
      <Icon size={16} className={clsx("mt-px shrink-0", icon === "error" ? "text-neg" : icon === "ok" ? "text-pos" : "text-ink-2")} aria-hidden />
      <span>{children}</span>
    </p>
  );
}
