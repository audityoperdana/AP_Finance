"use client";

import { useEffect, useState, useTransition } from "react";
import { BellRing } from "lucide-react";
import { ListGroup } from "@/components/ios";
import { Alert } from "@/components/ui";
import { deletePushSubscription, getPushPublicKey, savePushSubscription, sendTestPush } from "@/app/(app)/actions";

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const SwitchKnob = ({ on }: { on: boolean }) => (
  <span className="relative block h-[31px] w-[51px] rounded-[8px] transition-colors" style={{ background: on ? "#14663a" : "#64748b" }}>
    <span className="absolute left-[2px] top-[2px] size-[27px] rounded-[6px] shadow transition-transform" style={{ background: "#fff", transform: on ? "translateX(20px)" : undefined }} />
  </span>
);

/** Saklar notifikasi untuk perangkat ini. Banner di aplikasi tetap muncul walau saklarnya mati. */
export function ReminderToggle({ title = "Pengingat tagihan", description = "Notifikasi 7, 3, dan 1 hari sebelum jatuh tempo, sekitar pukul 07.00", fallback = "Pengingat tetap tampil di Beranda." }: { title?: string; description?: string; fallback?: string }) {
  const [state, setState] = useState<"checking" | "off" | "on" | "install" | "unsupported">("checking");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      // iPhone baru membuka notifikasi web setelah aplikasi ditaruh di layar utama.
      setState(/iPhone|iPad/.test(navigator.userAgent) ? "install" : "unsupported");
      return;
    }
    navigator.serviceWorker.getRegistration("/sw.js").then((r) => r?.pushManager.getSubscription()).then((s) => setState(s && Notification.permission === "granted" ? "on" : "off")).catch(() => setState("off"));
  }, []);

  const turnOn = async () => {
    if ((await Notification.requestPermission()) !== "granted") return setError("Notifikasi diblokir. Izinkan lewat pengaturan peramban atau ponsel, lalu coba lagi.");
    const key = await getPushPublicKey();
    if (!key) return setError("Notifikasi belum disiapkan di server. Isi SUPABASE_SECRET_KEY di Vercel dan jalankan file migrasi 20261231000000_cards_subscriptions.sql.");
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe(); // selalu alamat baru, supaya tidak bentrok dengan akun lain di perangkat ini
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
    const res = await savePushSubscription(sub.toJSON());
    if (res?.error) { await sub.unsubscribe(); return setError(res.error); }
    setState("on");
  };
  const turnOff = async () => {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await deletePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    setState("off");
  };
  const test = async () => {
    const sub = await (await navigator.serviceWorker.getRegistration("/sw.js"))?.pushManager.getSubscription();
    if (!sub) return setState("off");
    const res = await sendTestPush(sub.endpoint);
    if (res?.error) setError(res.error); else setSent(true);
  };
  const run = (job: () => Promise<unknown>) => { setError(null); setSent(false); start(async () => { try { await job(); } catch { setError("Notifikasi gagal diatur. Periksa koneksi lalu coba lagi."); } }); };
  const on = state === "on";
  const canToggle = on || state === "off";

  return (
    <div>
      <ListGroup>
        <li className="flex min-h-[64px] items-center gap-3.5 px-4 py-2.5">
          <span className="grid size-[36px] shrink-0 place-items-center rounded-[9px] bg-[#9a4a00] text-white" aria-hidden><BellRing size={19} /></span>
          <span className="min-w-0 flex-1">
            <span id="rem-title" className="block text-[15px] font-medium text-ink">{title}</span>
            <span id="rem-desc" className="block text-xs text-ink-2">
              {state === "install" ? "Di iPhone: buka menu Bagikan, pilih Tambah ke Layar Utama, lalu nyalakan dari sana."
                : state === "unsupported" ? `Peramban ini tidak mendukung notifikasi. ${fallback}`
                : description}
            </span>
          </span>
          {canToggle && (
            <button
              type="button" role="switch" aria-checked={on} aria-labelledby="rem-title" aria-describedby="rem-desc" disabled={pending}
              onClick={() => run(on ? turnOff : turnOn)}
              className="grid h-11 w-14 shrink-0 place-items-center disabled:opacity-60"
            >
              <SwitchKnob on={on} />
            </button>
          )}
        </li>
        {on && (
          <li>
            <button type="button" disabled={pending} onClick={() => run(test)} className="min-h-[48px] w-full px-4 text-[15px] font-medium text-brand hover:bg-ink/5 disabled:opacity-60">
              {pending ? "Mengirim…" : "Kirim notifikasi uji"}
            </button>
          </li>
        )}
      </ListGroup>
      {sent && <div className="mt-2" role="status"><Alert tone="brand" title="Terkirim">Kalau belum muncul dalam satu menit, buka Pengaturan ponsel, lalu Notifikasi, dan izinkan aplikasi ini. Pastikan juga mode Fokus mati.</Alert></div>}
      {error && <div className="mt-2"><Alert tone="neg">{error}</Alert></div>}
    </div>
  );
}
