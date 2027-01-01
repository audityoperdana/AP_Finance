"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Smartphone } from "lucide-react";
import { ConfirmSheet, IconTile, ListGroup, ListSection, RowContent, Segmented } from "@/components/ios";
import { Alert } from "@/components/ui";
import { createNotifKey, revokeNotifKey } from "@/app/(app)/actions";

const actionCls = "flex min-h-[52px] w-full items-center justify-center px-4 text-[15px] font-semibold disabled:opacity-60";
type Phone = "iphone" | "android";

function CopyRow({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setState("ok"); } catch { setState("fail"); }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <li className="flex items-center gap-3 py-2 pl-4 pr-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-2">{label}</p>
        <p className="select-all whitespace-pre-line break-all font-mono text-[13px] text-ink">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-ink-2">{hint}</p>}
      </div>
      <button type="button" onClick={copy} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-brand hover:bg-ink/5" aria-label={`Salin ${label}`}>
        {state === "ok" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        <span aria-live="polite">{state === "ok" ? "Tersalin" : state === "fail" ? "Tekan lama" : "Salin"}</span>
      </button>
    </li>
  );
}

const STEPS: Record<Phone, string[]> = {
  iphone: [
    "Pastikan iPhone memakai iOS 27 atau lebih baru: Settings, General, About.",
    "Buka aplikasi Shortcuts, buat shortcut baru, lalu tambahkan pemicu notifikasi di bagian Automation (When I receive a notification). Pilih aplikasi bank dan e-wallet Anda saja.",
    "Tambahkan aksi Get Contents of URL. Tempel Alamat di atas. Ubah Method menjadi POST.",
    "Di Headers, tambah satu baris. Kolom kiri diisi kata Authorization, persis seperti itu. Kolom kanan diisi tempelan Kunci di atas.",
    "Di Request Body pilih JSON. Tambah tiga baris Text. Kolom kiri: app, title, dan body.",
    "Kolom kanan jangan diketik. Kosongkan, ketuk Select Variable di atas keyboard, lalu pilih Notification di kotak paling atas. Ketuk label Notification yang muncul, lalu pilih Title atau Body sesuai barisnya.",
    "Untuk baris app, pilih App, ketuk labelnya sekali lagi, lalu pilih Bundle Identifier. Kalau benar, ketiga isinya menjadi label berwarna, bukan tulisan biasa.",
    "Pada kotak When I receive a notification, nyalakan sakelar Automation. Notify boleh mati.",
    "Buka tombol info shortcut, Privacy, lalu nyalakan Allow Running When Locked.",
    "Tekan tombol jalankan sekali dan izinkan akses ke alamat ini. Status di halaman ini berubah menjadi Tersambung.",
  ],
  android: [
    "Pasang MacroDroid dari Play Store. Versi gratisnya cukup, karena hanya perlu satu macro.",
    "Buat macro baru. Trigger: Notification, Notification Received. Pilih aplikasi bank dan e-wallet Anda saja, isi teks Any. Beri izin akses notifikasi.",
    "Action: HTTP Request. Method POST, lalu tempel Alamat di atas.",
    "Di Header Params, tambah satu baris: nama Authorization, isinya tempelan Kunci di atas.",
    "Di Content Body pilih tipe text/plain, lalu tempel Isi Content Body di atas. Tiap variabel harus di barisnya sendiri.",
    "Simpan dan nyalakan macro. Di pengaturan baterai HP, izinkan MacroDroid berjalan tanpa batasan supaya tidak dimatikan sistem.",
    "Tekan Test actions. Status di halaman ini berubah menjadi Tersambung.",
  ],
};

export function ConnectPhone({ endpoint, connected, lastSeen }: { endpoint: string; connected: boolean; lastSeen: string | null }) {
  const router = useRouter();
  const [key, setKey] = useState<string | null>(null);
  const [phone, setPhone] = useState<Phone>("iphone");
  const [showGuide, setShowGuide] = useState(false);
  const [confirming, setConfirming] = useState<"revoke" | "renew" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const waiting = connected && !lastSeen;

  useEffect(() => {
    if (/android/i.test(navigator.userAgent)) setPhone("android");
  }, []);

  // Menunggu kiriman pertama dari HP: periksa berkala selama halaman terlihat.
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 5000);
    return () => clearInterval(t);
  }, [waiting, router]);

  const create = () => start(async () => {
    const res = await createNotifKey();
    setError(res.error ?? null);
    setKey(res.key ?? null);
    setShowGuide(!res.error);
    setConfirming(null);
  });
  const revoke = () => start(async () => {
    const res = await revokeNotifKey();
    setError(res?.error ?? null);
    setKey(null);
    setShowGuide(false);
    setConfirming(null);
  });

  return (
    <ListSection onNavy title="HP Anda" footer="Kunci ini hanya bisa mengirim notifikasi. Tidak bisa membaca data keuangan, dan bukan PIN atau kata sandi bank. Promo dan OTP tidak disimpan.">
      <div className="space-y-3">
        {error && <Alert tone="neg">{error}</Alert>}
        <ListGroup>
          <li aria-live="polite">
            <RowContent
              icon={<IconTile icon={Smartphone} fg="#ffffff" bg="#5b21b6" />}
              title={!connected ? "Belum tersambung" : waiting ? "Menunggu kiriman pertama…" : "Tersambung"}
              subtitle={!connected ? "Sekali siapkan, sekitar 5 menit" : waiting ? "Halaman ini berubah sendiri" : `Terakhir menerima ${lastSeen}`}
            />
          </li>
          {!connected && <li><button type="button" disabled={pending} onClick={create} className={`${actionCls} text-brand`}>{pending ? "Membuat kunci…" : "Buat kunci dan mulai"}</button></li>}
          {connected && !key && <li><button type="button" onClick={() => setShowGuide((v) => !v)} aria-expanded={showGuide} className={`${actionCls} text-brand`}>{showGuide ? "Tutup panduan" : "Lihat panduan"}</button></li>}
          {connected && !key && <li><button type="button" onClick={() => setConfirming("renew")} className={`${actionCls} text-brand`}>Buat kunci baru</button></li>}
          {connected && <li><button type="button" onClick={() => setConfirming("revoke")} className={`${actionCls} text-neg`}>Putuskan</button></li>}
        </ListGroup>

        {showGuide && connected && (
          <>
            <Segmented<Phone> onNavy label="Jenis HP" value={phone} onChange={setPhone} options={[{ value: "iphone", label: "iPhone" }, { value: "android", label: "Android" }]} />
            <ListGroup>
              {key && <CopyRow label="Kunci" value={`Bearer ${key}`} hint="Hanya tampil sekali. Salin sekarang, jangan bagikan." />}
              <CopyRow label="Alamat" value={endpoint} />
              {phone === "android" && <CopyRow label="Isi Content Body" value={"{not_app_name}\n{not_title}\n{notification}"} />}
            </ListGroup>
            <div className="glass rounded-[20px] px-4 py-3">
              <ol className="space-y-2.5">
                {STEPS[phone].map((s, i) => (
                  <li key={s} className="flex gap-3 text-sm leading-relaxed text-ink">
                    <span className="num mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand" aria-hidden>{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs text-ink-2">Nama menu bisa sedikit berbeda menurut versi dan bahasa HP.</p>
            </div>
          </>
        )}
      </div>
      <ConfirmSheet
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={confirming === "renew" ? "Buat kunci baru?" : "Putuskan HP ini?"}
        message={confirming === "renew" ? "Kunci lama langsung berhenti bekerja. Tempel kunci baru di HP Anda." : "Notifikasi tidak lagi tercatat. Transaksi yang sudah ada tetap tersimpan."}
        confirmLabel={confirming === "renew" ? "Buat kunci baru" : "Putuskan"}
        onConfirm={confirming === "renew" ? create : revoke}
        pending={pending}
      />
    </ListSection>
  );
}
