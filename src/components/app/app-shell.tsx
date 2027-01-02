"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MobileMenu } from "./mobile-nav";
import { hueFor } from "./nav-items";
import { Sidebar } from "./sidebar";
import { TransactionForm } from "./transaction-form";
import { PageSkeleton } from "./page-skeleton";
import { PrivacyToggle } from "./privacy-toggle";
import type { Account, Category, Member, TxnType } from "@/lib/types";
import { QUICK_ADD_EVENT, type QuickAddMode } from "@/lib/quick-add";
import { MultiEntryForm } from "./multi-entry-form";
import { VoiceEntry } from "./voice-entry";
import { Segmented } from "@/components/ios";

const dayLabel = () => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long" }).format(new Date());

interface Props {
  children: React.ReactNode;
  familyId: string;
  familyName: string;
  displayName: string;
  role: string;
  userId: string;
  accounts: Account[];
  categories: Category[];
  members: Member[];
  frequentCategoryIds: string[];
  scanEnabled: boolean;
}

export function AppShell({ children, familyId, familyName, displayName, role, userId, accounts, categories, members, frequentCategoryIds, scanEnabled }: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [formKey, setFormKey] = useState(0);
  const [live, setLive] = useState(false);
  const [quickType, setQuickType] = useState<TxnType>("expense");
  const [quickMode, setQuickMode] = useState<QuickAddMode>("single");

  const openQuickAdd = (type: TxnType = "expense", mode: QuickAddMode = "single") => {
    setQuickType(type);
    setQuickMode(mode);
    setFormKey((k) => k + 1);
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  };

  useEffect(() => {
    const onOpen = (e: Event) => { const d = (e as CustomEvent<{ type: TxnType; mode?: QuickAddMode }>).detail; openQuickAdd(d?.type ?? "expense", d?.mode ?? "single"); };
    window.addEventListener(QUICK_ADD_EVENT, onOpen);
    return () => window.removeEventListener(QUICK_ADD_EVENT, onOpen);
  }, []);

  // Sinkronisasi real-time: perubahan dari pasangan langsung muncul.
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };
    const channel = supabase.channel(`family-${familyId}`);
    for (const table of ["transactions", "accounts", "categories", "budgets", "budget_lines"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `family_id=eq.${familyId}` }, refresh);
    }
    channel.subscribe((status) => setLive(status === "SUBSCRIBED"));
    // Saluran terpisah: tabel tagihan baru ada setelah migrasinya dijalankan, dan tidak boleh mengganggu yang utama.
    const bills = supabase.channel(`family-bills-${familyId}`);
    for (const table of ["bills", "bill_payments"]) {
      bills.on("postgres_changes", { event: "*", schema: "public", table, filter: `family_id=eq.${familyId}` }, refresh);
    }
    bills.subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
      supabase.removeChannel(bills);
    };
  }, [familyId, router]);

  // Pintasan keyboard: tekan "n" untuk catat transaksi (desktop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "n" && !e.metaKey && !e.ctrlKey && !["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) && !dialogRef.current?.open) {
        e.preventDefault();
        openQuickAdd();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div data-hue={hueFor(usePathname())} className="shell flex min-h-dvh">
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:text-ink focus:px-3 focus:py-2">Lewati ke konten</a>
      <Sidebar familyName={familyName} displayName={displayName} role={role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="edge-fade sticky top-0 z-20 flex items-center justify-between gap-3 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-on-canvas min-[428px]:px-5 sm:px-6">
          <MobileMenu familyName={familyName} displayName={displayName} />
          <div className="min-w-0 flex-1 lg:hidden">
            <p className="truncate text-[15px] font-semibold leading-tight" suppressHydrationWarning>{dayLabel()}</p>
            <p className="truncate text-xs text-on-canvas-2">{familyName}</p>
          </div>
          <p className="hidden text-sm text-on-canvas lg:block">
            <span className={live ? "text-pos" : "text-on-canvas"} aria-hidden>●</span> {live ? "Tersinkron langsung" : "Menyambungkan…"}
          </p>
          <div className="flex items-center gap-2">
          <PrivacyToggle />
          <button type="button" onClick={() => openQuickAdd()} aria-label="Catat transaksi" className="press grid size-11 place-items-center rounded-[10px] text-[#fff] [background:#121216] dark:text-[#121216] dark:[background:#fff] lg:hidden"><Plus size={22} aria-hidden /></button>
          <button onClick={() => openQuickAdd()} className="hidden min-h-11 items-center gap-2 press lens rounded-[10px] px-4 text-sm font-semibold text-ink lg:inline-flex">
            <Plus size={18} aria-hidden /> Catat transaksi <kbd className="ml-1 rounded bg-ink/10 px-1.5 text-xs">N</kbd>
          </button>
          </div>
        </header>
        <main id="konten" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] pt-3 min-[428px]:px-5 sm:px-6 lg:pb-10"><PageSkeleton>{children}</PageSkeleton></main>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="quick-add-title"
        className="sheet-glass mx-2 mb-2 mt-auto max-h-[90dvh] w-[calc(100%-1rem)] max-w-none overflow-y-auto rounded-[22px] p-0 backdrop:bg-black/60 backdrop:backdrop-blur-[3px] sm:m-auto sm:max-w-lg"
        onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}
      >
        <div className="sheet-bar sticky top-0 z-10 flex items-center justify-between px-5 pb-2 pt-4">
          <h2 id="quick-add-title" className="font-display text-lg font-bold">Catat transaksi</h2>
          <button onClick={() => dialogRef.current?.close()} className="grid size-11 place-items-center rounded-[10px] hover:bg-canvas" aria-label="Tutup"><X size={20} aria-hidden /></button>
        </div>
        <div className="space-y-4 px-5 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] sm:pb-6">
          <Segmented<"single" | "voice" | "multi">
            label="Cara mencatat"
            value={quickMode === "scan" ? "multi" : quickMode}
            onChange={(v) => { setQuickMode(v); setFormKey((k) => k + 1); }}
            options={[{ value: "single", label: "Ketik" }, { value: "voice", label: "Suara" }, { value: "multi", label: scanEnabled ? "Pindai" : "Beberapa" }]}
          />
          {quickMode === "single" ? (
            <TransactionForm
              key={formKey}
              accounts={accounts}
              categories={categories}
              members={members}
              currentUserId={userId}
              defaultType={quickType}
              frequentCategoryIds={frequentCategoryIds}
              autoFocus
              onSaved={() => setTimeout(() => dialogRef.current?.close(), 700)}
            />
          ) : quickMode === "voice" ? (
            <VoiceEntry
              key={formKey}
              accounts={accounts}
              categories={categories}
              voiceEnabled={scanEnabled}
              onSaved={() => setTimeout(() => dialogRef.current?.close(), 1200)}
            />
          ) : (
            <MultiEntryForm
              key={formKey}
              accounts={accounts}
              categories={categories}
              autoScan={quickMode === "scan"}
              scanEnabled={scanEnabled}
              onSaved={() => setTimeout(() => dialogRef.current?.close(), 900)}
            />
          )}
        </div>
      </dialog>
    </div>
  );
}
