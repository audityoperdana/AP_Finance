"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { Check, ChevronRight, Copy, Eye, EyeOff, ScanFace } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { BankCard } from "@/components/cards/bank-card";
import { CardFields, type CardDraft } from "@/components/cards/card-fields";
import { InlineField, RowContent, inlineInputCls } from "@/components/ios";
import { Alert, Button } from "@/components/ui";
import { saveCard } from "@/app/(app)/actions";
import { deleteCardNumber, finishRegister, saveCardNumber, startRegister, startUnlock, unlockWithPasskey, unlockWithPassword } from "@/app/(app)/kartu/actions";
import { guessBrand, type Brand } from "@/lib/brands";
import type { CardNumber } from "@/lib/card-crypto";
import type { CardDetail } from "@/lib/card-details";
import { groupDigits } from "@/lib/card-format";
import { formatDate, rupiah } from "@/lib/format";
import { ACCOUNT_KIND_LABEL, type Account } from "@/lib/types";

const box = "overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10";

export function CardSheet({ account, detail, brands, owner, hasNumber, isAdmin, editing = false, onSaved }: { account: Account; detail?: CardDetail; brands: Brand[]; owner: string; hasNumber: boolean | null; isAdmin: boolean; /** Langsung ke tampilan edit */ editing?: boolean; /** Dipanggil saat edit yang dibuka langsung selesai */ onSaved: (message?: string) => void }) {
  const [view, setView] = useState<"detail" | "edit">(editing ? "edit" : "detail");
  const [saved, setSaved] = useState<string | null>(null);
  const back = (message?: string) => { if (editing) return onSaved(message); setView("detail"); setSaved(message ?? null); };
  if (view === "edit") return <CardEditor account={account} brands={brands} hasNumber={hasNumber} onDone={back} />;
  return (
    <div className="space-y-4 pt-2">
      {saved && <Alert tone="pos">{saved}</Alert>}
      <div className="mx-auto max-w-[320px]"><BankCard account={account} brand={brands.find((b) => b.slug === account.brand)} /></div>
      {hasNumber && account.kind !== "e_wallet" && <NumberBox accountId={account.id} />}
      <ul className={box}>
        <li><RowContent title="Jenis" value={ACCOUNT_KIND_LABEL[account.kind]} /></li>
        <li><RowContent title="Pemilik" value={owner} /></li>
        {isAdmin && <li><button type="button" onClick={() => setView("edit")} className="block w-full"><RowContent title="Edit kartu" subtitle={account.kind === "e_wallet" ? "Latar, logo, nama" : "Latar, nomor, masa berlaku, CVV, nama"} chevron /></button></li>}
      </ul>
      {detail && detail.subscriptions.length > 0 && (
        <section>
          <h3 className="mb-1.5 px-4 text-[13px] text-ink-2">Langganan dari kartu ini, sekitar <span className="num">{rupiah(detail.monthly)}</span> per bulan</h3>
          <ul className={box}>
            {detail.subscriptions.map((s) => (
              <li key={s.id}><Link href={s.next ? `/langganan?tanggal=${s.next}` : "/langganan"} className="block"><RowContent icon={<BrandLogo brand={brands.find((b) => b.slug === s.brand)} name={s.name} size={34} />} title={s.name} subtitle={s.next ? `Ditarik ${formatDate(s.next)}` : undefined} value={<span className="text-right"><span className="block font-semibold text-ink">{rupiah(s.amount)}</span><span className="block text-xs">per {s.per}</span></span>} /></Link></li>
            ))}
          </ul>
        </section>
      )}
      <Link href={`/transaksi?akun=${account.id}`} className="flex min-h-[52px] items-center justify-between rounded-[12px] bg-white px-4 text-[15px] font-semibold">Semua transaksi <ChevronRight size={18} className="text-ink-2" aria-hidden /></Link>
    </div>
  );
}

const HIDE_AFTER = 30;

/** onCard memberi tahu muka kartu saat nomor terbuka atau tertutup lagi. */
function NumberBox({ accountId, onEdit, onCard }: { accountId: string; onEdit?: (card: CardNumber | null) => void; onCard?: (card: CardNumber | null) => void }) {
  const [card, setCard] = useState<CardNumber | null>(null);
  const [left, setLeft] = useState(HIDE_AFTER);
  const [asking, setAsking] = useState(false); // kata sandi
  const [password, setPassword] = useState("");
  const [offer, setOffer] = useState(false); // tawarkan Face ID setelah kata sandi benar
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => { onCard?.(card); }, [card]); // eslint-disable-line react-hooks/exhaustive-deps -- hanya saat nomornya berubah
  const show = (c: CardNumber) => { setCard(c); setLeft(HIDE_AFTER); setAsking(false); setPassword(""); setError(null); };
  // Tutup lagi sendiri setelah 30 detik, atau begitu aplikasi ditinggalkan.
  useEffect(() => {
    if (!card) return;
    const t = setInterval(() => setLeft((n) => n - 1), 1000);
    const away = () => { if (document.hidden) setCard(null); };
    document.addEventListener("visibilitychange", away);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", away); };
  }, [card]);
  useEffect(() => { if (left <= 0) setCard(null); }, [left]);

  const unlock = () => start(async () => {
    setError(null);
    if (browserSupportsWebAuthn()) {
      const res = await startUnlock();
      if (!res.ok) return setError(res.error);
      if (res.options) {
        try {
          const done = await unlockWithPasskey(accountId, await startAuthentication({ optionsJSON: res.options }));
          if (done.ok) return show(done.card);
          setError(done.error);
        } catch { setError("Face ID dibatalkan. Anda bisa memakai kata sandi."); }
      }
    }
    setAsking(true);
  });
  const withPassword = () => start(async () => {
    const res = await unlockWithPassword(accountId, password);
    if (!res.ok) return setError(res.error);
    show(res.card);
    setOffer(browserSupportsWebAuthn());
  });
  const register = () => start(async () => {
    const res = await startRegister();
    if (!res.ok) { setOffer(false); return setError(res.error); }
    try {
      const done = await finishRegister(await startRegistration({ optionsJSON: res.options }));
      if (!done.ok) setError(done.error);
    } catch { setError("Face ID belum aktif. Coba lagi lain kali."); }
    setOffer(false);
  });
  const copy = async () => {
    if (!card) return;
    await navigator.clipboard.writeText(card.number);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-2">
      <div className="rounded-[14px] bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <dl className="min-w-0">
            <dt className="text-xs text-ink-2">Nomor</dt>
            <dd className="num whitespace-nowrap text-[clamp(14px,4.3vw,17px)] font-semibold tracking-wide">{card ? groupDigits(card.number) : "•••• •••• •••• ••••"}</dd>
            <div className="mt-2 flex gap-7">
              <div><dt className="text-xs text-ink-2">Berlaku sampai</dt><dd className="num text-[15px] font-semibold">{card ? card.expiry ?? "Belum diisi" : "••/••"}</dd></div>
              <div><dt className="text-xs text-ink-2">CVV</dt><dd className="num text-[15px] font-semibold">{card ? card.cvv ?? "Belum diisi" : "•••"}</dd></div>
            </div>
          </dl>
          <div className="flex shrink-0 flex-col gap-1">
            {card ? (
              <>
                <button type="button" onClick={copy} aria-label={copied ? "Nomor tersalin" : "Salin nomor"} className="press grid size-11 place-items-center rounded-[10px] bg-ink/[.07]">{copied ? <Check size={19} className="text-pos" aria-hidden /> : <Copy size={18} aria-hidden />}</button>
                <button type="button" onClick={() => setCard(null)} aria-label="Sembunyikan nomor" className="press grid size-11 place-items-center rounded-[10px] bg-ink/[.07]"><EyeOff size={19} aria-hidden /></button>
              </>
            ) : !asking && <button type="button" onClick={unlock} disabled={pending} className="press inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white disabled:opacity-60"><Eye size={18} aria-hidden /> {pending ? "Membuka…" : "Lihat"}</button>}
          </div>
        </div>
        {card && <p className="num mt-2 text-xs text-ink-2">Tertutup lagi dalam {left} detik</p>}
        {asking && !card && (
          <div className="mt-3 flex gap-2">
            <label htmlFor="ks-sandi" className="sr-only">Kata sandi akun Anda</label>
            <input id="ks-sandi" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); withPassword(); } }} placeholder="Kata sandi akun Anda" className="field min-w-0 flex-1" />
            <Button type="button" onClick={withPassword} disabled={pending} className="!px-5">{pending ? "…" : "Buka"}</Button>
          </div>
        )}
      </div>
      <div aria-live="polite">{error && <Alert tone="neg">{error}</Alert>}</div>
      {offer && card && <button type="button" onClick={register} disabled={pending} className="press flex min-h-[52px] w-full items-center gap-3 rounded-[12px] bg-white px-4 text-left text-[15px] font-semibold"><ScanFace size={21} aria-hidden /> Pakai Face ID lain kali</button>}
      {onEdit && <button type="button" onClick={() => onEdit(card)} className="min-h-11 px-4 text-sm font-semibold text-brand">Ganti atau hapus nomor</button>}
    </div>
  );
}

/** Satu tampilan edit: latar, nomor dan masa berlaku, lalu bank dan nama. Muka kartu di atas ikut berubah. */
function CardEditor({ account, brands, hasNumber, onDone }: { account: Account; brands: Brand[]; hasNumber: boolean | null; onDone: (message?: string) => void }) {
  const [name, setName] = useState(account.name);
  const [draft, setDraft] = useState<CardDraft>({
    brand: account.brand ?? guessBrand(brands, account.name, ["bank", "wallet"])?.slug ?? null,
    last4: account.last4 ?? "", card_network: account.card_network ?? "", card_theme: account.card_theme ?? "", photo: account.photo,
  });
  const canNumber = hasNumber !== null && account.kind !== "e_wallet";
  const [typing, setTyping] = useState(!hasNumber); // kolom isian, bukan nomor terkunci
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [shown, setShown] = useState<CardNumber | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const typed = typing && number.length > 0;

  const save = (data: FormData) => start(async () => {
    setError(null);
    if (canNumber && typing && (number || expiry || cvv)) {
      const res = await saveCardNumber(account.id, { number, expiry: expiry || null, cvv: cvv || null });
      if (!res.ok) return setError(res.error);
    }
    const res = await saveCard(undefined, data);
    if (res?.ok) onDone(res.message); else setError(res?.error ?? "Kartu belum tersimpan. Coba lagi.");
  });
  const remove = () => start(async () => {
    const res = await deleteCardNumber(account.id);
    if (res.ok) onDone("Nomor dihapus."); else setError(res.error);
  });

  return (
    <form className="space-y-4 pt-2" autoComplete="off" onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
      <CardFields
        brands={brands} kind={account.kind} name={name} onChange={setDraft}
        value={typed && number.length >= 4 ? { ...draft, last4: number.slice(-4) } : draft}
        edit={{
          full: typing ? (number || expiry || cvv ? { number, expiry: expiry || null, cvv: cvv || null } : null) : shown,
          locked: canNumber && (!typing || typed || Boolean(hasNumber)),
          number: canNumber && (
            <section aria-label="Nomor kartu" className="space-y-2">
              {typing ? (
                <>
                  <ul className={box}>
                    <InlineField id="kn-nomor" label="Nomor kartu"><input id="kn-nomor" inputMode="numeric" autoComplete="off" value={groupDigits(number)} onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 19))} placeholder="opsional" className={`num ${inlineInputCls}`} /></InlineField>
                    <InlineField id="kn-exp" label="Berlaku s.d."><input id="kn-exp" inputMode="numeric" autoComplete="off" value={expiry} onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 4); setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d); }} placeholder="BB/TT" className={`num ${inlineInputCls}`} /></InlineField>
                    <InlineField id="kn-cvv" label="CVV"><input id="kn-cvv" inputMode="numeric" autoComplete="off" value={cvv} onChange={(e) => setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="opsional" className={`num ${inlineInputCls}`} /></InlineField>
                  </ul>
                  <p className="px-4 text-xs text-ink-2">Disimpan terenkripsi dan hanya terbuka dengan Face ID atau kata sandi. PIN tidak perlu diisi.</p>
                  {hasNumber && (
                    <div className="flex gap-2 px-2">
                      <button type="button" onClick={() => { setTyping(false); setNumber(""); setExpiry(""); setCvv(""); }} className="min-h-11 px-2 text-sm font-semibold text-brand">Batal ganti</button>
                      <button type="button" disabled={pending} onClick={remove} className="min-h-11 px-2 text-sm font-semibold text-neg">Hapus nomor</button>
                    </div>
                  )}
                </>
              ) : <NumberBox accountId={account.id} onCard={setShown} onEdit={(c) => { setNumber(c?.number ?? ""); setExpiry(c?.expiry ?? ""); setCvv(c?.cvv ?? ""); setTyping(true); }} />}
            </section>
          ),
        }}
      />
      <ul className={box}>
        <InlineField id="ce-name" label="Nama akun"><input id="ce-name" name="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={inlineInputCls} /></InlineField>
      </ul>
      <div aria-live="polite">{error && <Alert tone="neg">{error}</Alert>}</div>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan kartu"}</Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => onDone()}>Batal</Button>
      <input type="hidden" name="id" value={account.id} />
    </form>
  );
}
