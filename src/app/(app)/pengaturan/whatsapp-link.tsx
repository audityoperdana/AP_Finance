"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { ConfirmSheet, IconTile, InlineField, ListGroup, RowContent, inlineInputCls } from "@/components/ios";
import { Alert } from "@/components/ui";
import { createWhatsappCode, setWhatsappAccount, unlinkWhatsapp } from "@/app/(app)/actions";

const actionCls = "flex min-h-[52px] w-full items-center justify-center px-4 text-[15px] font-semibold disabled:opacity-60";

export function WhatsappLink({ botNumber, linked, accountId, accounts }: {
  botNumber: string;
  linked: { label: string } | null;
  accountId: string | null;
  accounts: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [account, setAccount] = useState(accountId ?? accounts[0]?.id ?? "");
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();

  // Kembali dari WhatsApp: muat ulang supaya status "Terhubung" langsung tampil.
  useEffect(() => {
    if (!code || linked) return;
    const onShow = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [code, linked, router]);

  if (accounts.length === 0) return <ListGroup><li><RowContent title="Tambahkan akun dulu" subtitle="WhatsApp perlu tahu uangnya keluar dari mana" /></li></ListGroup>;

  const changeAccount = (id: string) => {
    setAccount(id);
    setCode(null);
    if (linked) start(async () => setError((await setWhatsappAccount(id))?.error ?? null));
  };
  const connect = () => start(async () => {
    const res = await createWhatsappCode(account);
    setError(res.error ?? null);
    setCode(res.code ?? null);
  });
  const unlink = () => start(async () => {
    const res = await unlinkWhatsapp();
    setError(res?.error ?? null);
    setCode(null);
    setConfirming(false);
  });

  return (
    <div className="space-y-3">
      {error && <Alert tone="neg">{error}</Alert>}
      <ListGroup>
        <li>
          <RowContent icon={<IconTile icon={MessageCircle} fg="#ffffff" bg="#0b8a4b" />} title={linked ? "Terhubung" : "Belum terhubung"} subtitle={linked?.label ?? "Catat transaksi dengan mengirim chat"} />
        </li>
        <InlineField id="wa-account" label="Akun bawaan">
          <select id="wa-account" value={account} disabled={pending} onChange={(e) => changeAccount(e.target.value)} className={inlineInputCls}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </InlineField>
        {!linked && code && (
          <>
            <li aria-live="polite"><RowContent title="Kode" subtitle="Berlaku 15 menit" value={<span className="font-semibold tracking-wider text-ink">{code}</span>} /></li>
            <li>
              <a className={`${actionCls} text-brand`} href={`https://wa.me/${botNumber}?text=${encodeURIComponent(`HUBUNGKAN ${code}`)}`} target="_blank" rel="noreferrer">Buka WhatsApp, lalu tekan kirim</a>
            </li>
          </>
        )}
        {!linked && !code && <li><button type="button" onClick={connect} disabled={pending} className={`${actionCls} text-brand`}>{pending ? "Menyiapkan…" : "Hubungkan WhatsApp"}</button></li>}
        {linked && <li><button type="button" onClick={() => setConfirming(true)} disabled={pending} className={`${actionCls} text-neg`}>Putuskan</button></li>}
      </ListGroup>
      <ConfirmSheet open={confirming} onClose={() => setConfirming(false)} title="Putuskan WhatsApp?" message="Chat tidak lagi tercatat. Transaksi yang sudah ada tetap tersimpan." confirmLabel="Putuskan" onConfirm={unlink} pending={pending} />
    </div>
  );
}
