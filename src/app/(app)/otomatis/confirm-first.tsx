"use client";

import { useState, useTransition } from "react";
import { ListChecks } from "lucide-react";
import { ListGroup, ListSection } from "@/components/ios";
import { Alert } from "@/components/ui";
import { setNotifConfirm } from "@/app/(app)/actions";
import { ReminderToggle, SwitchKnob } from "@/app/(app)/langganan/reminder-toggle";

/** Pilihan per anggota: catat langsung, atau tanya dulu lewat notifikasi aplikasi ini. */
export function ConfirmFirst({ on }: { on: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <ListSection onNavy title="Konfirmasi" footer={on ? "Transaksi belum dihitung di saldo sampai Anda menekan Catat." : "Saat mati, transaksi yang jelas langsung tercatat. Yang meragukan tetap ditanyakan."}>
      <div className="space-y-3">
        <ListGroup>
          <li className="flex min-h-[64px] items-center gap-3.5 px-4 py-2.5">
            <span className="grid size-[36px] shrink-0 place-items-center rounded-[9px] bg-[#5b21b6] text-white" aria-hidden><ListChecks size={19} /></span>
            <span className="min-w-0 flex-1">
              <span id="cf-title" className="block text-[15px] font-medium text-ink">Tanya dulu sebelum mencatat</span>
              <span id="cf-desc" className="block text-xs text-ink-2">Setiap transaksi menunggu satu ketukan dari Anda</span>
            </span>
            <button
              type="button" role="switch" aria-checked={on} aria-labelledby="cf-title" aria-describedby="cf-desc" disabled={pending}
              onClick={() => start(async () => setError((await setNotifConfirm(!on))?.error ?? null))}
              className="grid h-11 w-14 shrink-0 place-items-center disabled:opacity-60"
            >
              <SwitchKnob on={on} />
            </button>
          </li>
        </ListGroup>
        {error && <Alert tone="neg">{error}</Alert>}
        {on && <ReminderToggle title="Notifikasi di HP ini" description="Ketuk notifikasinya, lalu tekan Catat. Saklar ini juga untuk pengingat tagihan." fallback="Transaksi tetap menunggu di halaman ini dan di Beranda." />}
      </div>
    </ListSection>
  );
}
