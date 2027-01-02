"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { ArrowLeftRight, CircleAlert, CircleCheck, Loader2, Mic, Square, Trash2 } from "lucide-react";
import { Alert, Button, Textarea } from "@/components/ui";
import { Segmented } from "@/components/ios";
import { readSpokenText, saveSpoken } from "@/app/(app)/actions";
import { formatNumber, parseRupiahInput, rupiah, todayJakarta } from "@/lib/format";
import { openQuickAdd } from "@/lib/quick-add";
import { MAX_SECONDS, startRecording, type Recording } from "@/lib/suara/record";
import type { SpokenEntry } from "@/lib/suara/parse";
import type { Account, Category } from "@/lib/types";

const LAST_ACCOUNT_KEY = "kk:last-account";
type Phase = "idle" | "starting" | "recording" | "reading" | "review" | "done";
interface Row { key: string; heard: SpokenEntry; type: "income" | "expense"; amount: string; categoryId: string; accountId: string; date: string; description: string }

const cellCls = "block w-full min-h-11 bg-transparent text-[15px] text-ink placeholder:text-ink-2/70 focus:outline-none";
const clock = (s: number) => `${Math.floor(s / 60)}.${String(s % 60).padStart(2, "0")}`;

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Mikrofon belum diizinkan. Izinkan mikrofon untuk aplikasi ini di pengaturan HP, lalu coba lagi.";
  if (name === "NotFoundError") return "Mikrofon tidak ditemukan di perangkat ini.";
  return "Mikrofon tidak bisa dipakai saat ini. Tulis atau dikte lewat keyboard.";
}

/** Ucapkan, cek, simpan. fromLink: baca teks dari alamat (#teks=...), dikirim pintasan iPhone. */
export function VoiceEntry({ accounts, categories, voiceEnabled, fromLink = false, onSaved }: { accounts: Account[]; categories: Category[]; voiceEnabled: boolean; fromLink?: boolean; onSaved?: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const recording = useRef<Recording | null>(null);
  const session = useRef(0); // naik setiap kali batal, supaya hasil yang terlambat diabaikan
  const bars = useRef<HTMLDivElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [twins, setTwins] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);
  const [quiet, setQuiet] = useState(false); // sudah beberapa detik merekam tanpa suara
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null); // rekaman terakhir yang gagal dibaca
  const [saving, startSaving] = useTransition();
  const active = useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
  const cats = useMemo(() => categories.filter((c) => !c.archived_at), [categories]);

  const read = useCallback(async (spoken: string) => {
    const mine = ++session.current;
    setError(null);
    setText(spoken);
    setPhase("reading");
    const res = await readSpokenText(spoken).catch(() => ({ error: "Tidak ada koneksi. Coba lagi.", entries: undefined }));
    if (mine !== session.current) return;
    if (!res.entries?.length) { setError(res.error ?? "Belum ada transaksi yang terbaca. Sebut barang dan nominalnya."); setPhase("idle"); return; }
    const last = localStorage.getItem(LAST_ACCOUNT_KEY);
    const fallback = active.find((a) => a.id === last) ?? active.find((a) => a.kind === "cash" || a.kind === "bank") ?? active[0];
    setRows(res.entries.map((e) => ({
      key: crypto.randomUUID(), heard: e, type: e.type, amount: e.amount ? formatNumber(e.amount) : "", categoryId: e.category_id ?? "",
      accountId: e.account_id ?? (e.asked ? "" : fallback?.id ?? ""), date: e.occurred_on, description: e.description,
    })));
    setTwins([]);
    setPhase("review");
  }, [active]);

  useEffect(() => { if (phase === "review") reviewHeading.current?.focus(); }, [phase]);

  // Teks dari pintasan iPhone ada di belakang tanda #, jadi tidak pernah terkirim ke log server.
  useEffect(() => {
    if (!fromLink) return;
    const take = () => {
      const raw = window.location.hash.match(/^#teks=(.*)$/)?.[1];
      if (!raw) return;
      history.replaceState(null, "", window.location.pathname);
      let spoken = raw;
      try { spoken = decodeURIComponent(raw.replace(/\+/g, " ")); } catch { /* teks tanpa URL Encode yang memuat % */ }
      if (spoken.trim()) void read(spoken.trim());
    };
    take();
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, [fromLink, read]);

  const cancel = useCallback(() => {
    session.current++;
    recording.current?.cancel();
    recording.current = null;
    setPhase((p) => (p === "recording" || p === "starting" || p === "reading" ? "idle" : p));
  }, []);

  // Mikrofon tidak boleh tetap menyala saat lembar ditutup, pindah halaman, atau aplikasi ditinggalkan.
  useEffect(() => {
    const dialog = root.current?.closest("dialog");
    const onHide = () => { if (document.visibilityState === "hidden" && recording.current) cancel(); };
    dialog?.addEventListener("close", cancel);
    document.addEventListener("visibilitychange", onHide);
    return () => { dialog?.removeEventListener("close", cancel); document.removeEventListener("visibilitychange", onHide); cancel(); };
  }, [cancel]);

  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  const start = async () => {
    const mine = ++session.current;
    setError(null);
    setClip(null);
    setQuiet(false);
    setPhase("starting");
    try {
      const rec = await startRecording();
      if (mine !== session.current) { rec.cancel(); return; }
      recording.current = rec;
      setSeconds(0);
      setPhase("recording");
    } catch (e) {
      if (mine !== session.current) return;
      setError(micError(e));
      setPhase("idle");
    }
  };

  const send = useCallback(async (wav: Blob, mine: number) => {
    const failed = (message: string) => { setClip({ blob: wav, url: URL.createObjectURL(wav) }); setError(message); setPhase("idle"); };
    const fd = new FormData();
    fd.set("suara", wav, "suara.wav");
    try {
      const res = await fetch("/api/suara", { method: "POST", body: fd });
      const json = await res.json().catch(() => null);
      if (mine !== session.current) return;
      if (res.ok && json?.text) { setClip(null); await read(json.text); return; }
      failed(json?.error ?? (res.redirected ? "Sesi masuk sudah habis. Muat ulang halaman, masuk lagi, lalu coba lagi." : `Pembaca suara tidak merespons (kode ${res.status}).`));
    } catch {
      if (mine === session.current) failed("Rekaman gagal dikirim. Periksa koneksi, lalu kirim ulang.");
    }
  }, [read]);

  const finish = useCallback(async () => {
    const rec = recording.current;
    if (!rec) return;
    recording.current = null;
    const mine = ++session.current;
    setPhase("reading");
    let wav: Blob | null;
    try {
      wav = await rec.finish();
    } catch {
      if (mine === session.current) { setError("Rekaman tidak bisa diproses di perangkat ini. Coba lagi, atau tulis lewat keyboard."); setPhase("idle"); }
      return;
    }
    if (mine !== session.current) return;
    if (!wav) { setError(`Mikrofon${rec.device ? ` “${rec.device}”` : ""} tidak mengirim suara sama sekali. Pastikan tidak dibisukan dan mikrofon yang dipilih benar, lalu coba lagi.`); setPhase("idle"); return; }
    await send(wav, mine);
  }, [send]);

  const resend = () => { if (!clip) return; setError(null); setPhase("reading"); void send(clip.blob, ++session.current); };

  useEffect(() => {
    if (phase !== "recording") return;
    const began = Date.now();
    const tick = setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) void finish();
    }, 250);
    let frame = 0;
    let heardAt = Date.now();
    const draw = () => {
      const measured = recording.current?.level() ?? null;
      const level = measured ?? 0;
      if (measured === null || measured > 0.12) { heardAt = Date.now(); setQuiet(false); } else if (Date.now() - heardAt > 3000) setQuiet(true);
      bars.current?.childNodes.forEach((n, i) => { (n as HTMLElement).style.transform = `scaleY(${Math.max(0.12, level * [0.5, 0.8, 1, 0.8, 0.5][i])})`; });
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => { clearInterval(tick); cancelAnimationFrame(frame); };
  }, [phase, finish]);

  const update = (key: string, patch: Partial<Row>) => { setTwins([]); setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r))); };
  const restart = () => { setRows([]); setText(""); setError(null); setPhase("idle"); };
  const remove = (key: string) => { setTwins([]); if (rows.length === 1) restart(); else setRows(rows.filter((r) => r.key !== key)); };

  const toSave = rows.filter((r) => !r.heard.issues.includes("transfer"));
  const incomplete = toSave.filter((r) => !parseRupiahInput(r.amount) || !r.categoryId || !r.accountId || !r.date).length;

  const save = () => startSaving(async () => {
    setError(null);
    const res = await saveSpoken(
      toSave.map((r) => ({ client_request_id: r.key, type: r.type, amount: parseRupiahInput(r.amount), occurred_on: r.date, account_id: r.accountId, category_id: r.categoryId, description: r.description })),
      twins.length > 0,
    ).catch(() => ({ error: "Tidak ada koneksi. Belum ada yang tersimpan, coba lagi.", twins: undefined, saved: undefined }));
    if (res.twins) { setTwins(res.twins); return; }
    if (res.error) { setError(res.error); return; }
    localStorage.setItem(LAST_ACCOUNT_KEY, toSave[toSave.length - 1].accountId);
    setSaved(res.saved ?? toSave.length);
    setPhase("done");
    onSaved?.();
  });

  if (!active.length) return <Alert tone="warn" title="Belum ada akun">Tambahkan akun di menu Pengaturan sebelum mencatat transaksi.</Alert>;

  return (
    <div ref={root} className="space-y-4">
      {phase === "done" && (
        <div role="status" className="flex flex-col items-center gap-3 rounded-[14px] bg-white px-4 py-8 text-center">
          <CircleCheck size={40} className="text-pos" aria-hidden />
          <p className="text-[17px] font-semibold text-ink">{saved} transaksi tersimpan</p>
          <Button type="button" variant="ghost" onClick={restart}>Catat lagi</Button>
        </div>
      )}

      {phase !== "review" && phase !== "done" && (
        <>
          {voiceEnabled && (
            <div className="flex flex-col items-center gap-3 rounded-[14px] bg-white px-4 py-6 text-center">
              <button
                type="button"
                onClick={phase === "recording" ? finish : start}
                disabled={phase === "starting" || phase === "reading"}
                aria-label={phase === "recording" ? "Selesai bicara" : "Mulai bicara"}
                className={clsx("press grid size-24 place-items-center rounded-[22px] text-[#fff] disabled:opacity-80", phase === "recording" ? "bg-[#b3122a]" : "bg-brand")}
              >
                {phase === "recording" ? <Square size={32} fill="currentColor" aria-hidden /> : phase === "idle" ? <Mic size={38} aria-hidden /> : <Loader2 size={34} className="animate-spin" aria-hidden />}
              </button>
              {phase === "recording" && (
                <div ref={bars} className="flex h-8 items-center gap-1.5" aria-hidden>
                  {[0, 1, 2, 3, 4].map((i) => <span key={i} className="h-full w-1.5 rounded-full bg-neg" style={{ transform: "scaleY(.12)" }} />)}
                </div>
              )}
              <div>
                <p role="status" className="text-[17px] font-semibold text-ink">
                  {phase === "recording" ? "Mendengarkan…" : phase === "reading" ? "Membaca ucapan…" : phase === "starting" ? "Menyalakan mikrofon…" : "Ketuk, lalu bicara"}
                </p>
                {phase === "recording"
                  ? <p className="num mt-1 text-[13px] text-ink-2">{clock(seconds)} dari {clock(MAX_SECONDS)}. Ketuk kotak merah kalau sudah selesai.{quiet && <span className="mt-1 block font-semibold text-warn">Suara belum terdengar. Dekatkan mikrofon atau bicara lebih keras.</span>}</p>
                  : <p className="mt-1 text-[13px] leading-relaxed text-ink-2">“Beli bensin 50 ribu pakai BCA, terus makan siang 30 ribu”<br />“Terima gaji 8 juta”</p>}
              </div>
              {(phase === "recording" || phase === "reading") && <button type="button" onClick={cancel} className="min-h-11 px-4 text-[15px] font-semibold text-brand">Batal</button>}
            </div>
          )}

          {error && <Note>{error}</Note>}
          {clip && phase === "idle" && (
            <div className="space-y-2 rounded-[14px] bg-white px-4 py-3">
              <p className="text-[13px] text-ink-2">Rekaman terakhir. Kalau suara Anda terdengar jelas di sini, mikrofonnya baik.</p>
              <audio controls src={clip.url} className="w-full" aria-label="Rekaman terakhir" />
              <button type="button" onClick={resend} className="min-h-11 text-[15px] font-semibold text-brand">Kirim ulang</button>
            </div>
          )}

          {phase === "idle" || !voiceEnabled ? (
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void read(text.trim()); }} className="space-y-2.5">
              <label htmlFor="voice-text" className="block px-1 text-[13px] font-medium text-ink-2">{voiceEnabled ? "Atau tulis, bisa juga pakai dikte keyboard" : "Tulis, atau ketuk mikrofon di keyboard lalu bicara"}</label>
              <Textarea id="voice-text" value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="Beli bensin 50 ribu pakai BCA" />
              {text.trim() && <Button type="submit" className="w-full" disabled={phase === "reading"}>{phase === "reading" ? "Membaca…" : "Cek dulu"}</Button>}
            </form>
          ) : null}
          {voiceEnabled && <p className="px-1 text-xs leading-relaxed text-ink-2">Rekaman dikirim ke Google Gemini untuk diubah menjadi teks, lalu dibuang oleh aplikasi ini. Dikte keyboard tidak memakai Gemini.</p>}
        </>
      )}

      {phase === "review" && (
        <>
          <section aria-labelledby="voice-heard" className="rounded-[14px] bg-white px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <h3 id="voice-heard" ref={reviewHeading} tabIndex={-1} className="text-[13px] font-medium text-ink-2 !outline-none">Yang terdengar</h3>
              <button type="button" onClick={() => { setRows([]); setError(null); setPhase("idle"); }} className="-my-2 min-h-11 px-1 text-[15px] font-semibold text-brand">Ubah</button>
            </div>
            <p className="text-[15px] leading-relaxed text-ink">“{text}”</p>
          </section>

          <ol className="space-y-3" aria-label="Periksa transaksi">
            {rows.map((r, i) => r.heard.issues.includes("transfer")
              ? <TransferRow key={r.key} row={r} onRemove={() => remove(r.key)} />
              : <CheckRow key={r.key} row={r} index={i} accounts={active} categories={cats} twin={twins.includes(r.key)} onChange={(p) => update(r.key, p)} onRemove={() => remove(r.key)} />)}
          </ol>

          {error && <Alert tone="neg">{error}</Alert>}
          {twins.length > 0 && <Alert tone="warn" title="Mungkin sudah tercatat">{twins.length} transaksi sama jenis, nominal, tanggal, dan akunnya dengan catatan lama. Hapus yang dobel, atau tetap simpan.</Alert>}

          {toSave.length > 0 && (
            <Button type="button" className="w-full" onClick={save} disabled={saving || incomplete > 0}>
              {saving ? "Menyimpan…" : incomplete ? `Lengkapi ${incomplete} transaksi dulu` : twins.length ? "Tetap simpan" : toSave.length === 1 ? `Simpan ${rupiah(parseRupiahInput(toSave[0].amount))}` : `Simpan ${toSave.length} transaksi`}
            </Button>
          )}
          <Button type="button" variant="ghost" className="w-full" onClick={restart}>Ulangi dari awal</Button>
        </>
      )}
    </div>
  );
}

function CheckRow({ row: r, index, accounts, categories, twin, onChange, onRemove }: { row: Row; index: number; accounts: Account[]; categories: Category[]; twin: boolean; onChange: (p: Partial<Row>) => void; onRemove: () => void }) {
  const n = index + 1;
  const amount = parseRupiahInput(r.amount);
  const { heard } = r;
  const notes: string[] = [];
  if (!amount) notes.push(heard.amounts.length ? "Terdengar lebih dari satu nominal. Pilih yang benar." : "Nominalnya belum terdengar.");
  if (!r.accountId) notes.push(heard.issues.includes("many_accounts") ? `Ada beberapa akun untuk ${heard.asked}. Pilih salah satu.` : `Akun ${heard.asked ?? ""} belum ada di aplikasi. Pilih akun lain.`);
  if (!r.categoryId) notes.push("Kategorinya belum diketahui.");
  if (heard.issues.includes("bad_date") && r.date === heard.occurred_on) notes.push("Tanggal yang disebut tidak sah atau di masa depan, jadi diisi hari ini.");
  if (twin) notes.push("Mirip transaksi yang sudah ada.");
  const assumed = !heard.account_id && !heard.asked && r.accountId;

  return (
    <li className={clsx("overflow-hidden rounded-[14px] bg-white", notes.length > 0 && "ring-2 ring-warn/60")}>
      <div className="flex items-center gap-2 pl-3 pr-1 pt-2">
        <div className="min-w-0 flex-1">
          <Segmented<"expense" | "income"> label={`Jenis transaksi ${n}`} value={r.type} onChange={(type) => type !== r.type && onChange({ type, categoryId: "" })} options={[{ value: "expense", label: "Pengeluaran" }, { value: "income", label: "Pemasukan" }]} />
        </div>
        <button type="button" onClick={onRemove} className="grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-ink/5" aria-label={`Hapus transaksi ${n}`}><Trash2 size={18} aria-hidden /></button>
      </div>
      <div className="flex items-baseline gap-2 px-4">
        <span className={clsx("shrink-0 whitespace-nowrap text-[17px] font-semibold", r.type === "expense" ? "text-neg" : "text-pos")} aria-hidden>{r.type === "expense" ? "−" : "+"} Rp</span>
        <input
          aria-label={`Nominal transaksi ${n}`}
          inputMode="numeric"
          value={r.amount}
          onChange={(e) => { const v = parseRupiahInput(e.target.value); onChange({ amount: v ? formatNumber(v) : "" }); }}
          placeholder="0"
          className={clsx(cellCls, "num !text-[26px] font-bold")}
        />
      </div>
      {!amount && heard.amounts.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-3" role="group" aria-label="Pilih nominal">
          {heard.amounts.map((a) => <button key={a} type="button" onClick={() => onChange({ amount: formatNumber(a) })} className="num min-h-11 rounded-[10px] bg-brand-soft px-4 text-[15px] font-semibold text-brand">{rupiah(a)}</button>)}
        </div>
      )}
      <div className="grid grid-cols-2 border-t border-ink/10">
        <Cell label="Kategori" missing={!r.categoryId}>
          <select aria-label={`Kategori transaksi ${n}`} value={r.categoryId} onChange={(e) => onChange({ categoryId: e.target.value })} className={cellCls}>
            <option value="">Pilih…</option>
            {categories.filter((c) => c.kind === r.type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Cell>
        <Cell label={assumed ? "Akun (tidak disebut)" : "Akun"} missing={!r.accountId} side>
          <select aria-label={`Akun transaksi ${n}`} value={r.accountId} onChange={(e) => onChange({ accountId: e.target.value })} className={cellCls}>
            <option value="">Pilih…</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Cell>
      </div>
      <div className="grid grid-cols-[1.12fr_1fr] border-t border-ink/10">
        <Cell label="Tanggal"><input aria-label={`Tanggal transaksi ${n}`} type="date" value={r.date} max={todayJakarta()} onChange={(e) => onChange({ date: e.target.value })} className={cellCls} /></Cell>
        <Cell label="Catatan" side><input aria-label={`Catatan transaksi ${n}`} value={r.description} maxLength={280} onChange={(e) => onChange({ description: e.target.value })} className={cellCls} /></Cell>
      </div>
      {notes.length > 0 && (
        <ul className="space-y-1 border-t border-ink/10 px-4 py-2.5">
          {notes.map((t) => <li key={t} className="flex items-start gap-2 text-[13px] leading-snug text-warn"><CircleAlert size={16} className="mt-px shrink-0" aria-hidden />{t}</li>)}
        </ul>
      )}
    </li>
  );
}

function Cell({ label, side, missing, children }: { label: string; side?: boolean; missing?: boolean; children: React.ReactNode }) {
  return (
    <div className={clsx("min-w-0 px-3 pt-2", side && "border-l border-ink/10")}>
      <span className={clsx("block truncate text-xs", missing ? "font-semibold text-warn" : "text-ink-2")} aria-hidden>{label}</span>
      {children}
    </div>
  );
}

/** Pindah uang antar akun bukan pengeluaran, jadi tidak disimpan dari sini. */
function TransferRow({ row, onRemove }: { row: Row; onRemove: () => void }) {
  return (
    <li className="rounded-[14px] bg-white px-4 py-3">
      <div className="flex items-start gap-3">
        <ArrowLeftRight size={20} className="mt-0.5 shrink-0 text-ink-2" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink">“{row.heard.text}”</p>
          <p className="mt-0.5 text-[13px] text-ink-2">Ini pindah uang antar akun atau bayar kartu, bukan pengeluaran. Tidak ikut disimpan di sini.</p>
        </div>
      </div>
      <div className="mt-1 flex gap-4 pl-8">
        <button type="button" onClick={() => openQuickAdd("transfer")} className="min-h-11 text-[15px] font-semibold text-brand">Catat sebagai Transfer</button>
        <button type="button" onClick={onRemove} className="min-h-11 text-[15px] font-semibold text-ink-2">Hapus</button>
      </div>
    </li>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="flex items-start gap-2 px-1 text-[13px] leading-snug text-neg"><CircleAlert size={16} className="mt-px shrink-0" aria-hidden /><span>{children}</span></p>;
}
