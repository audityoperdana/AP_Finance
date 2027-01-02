"use client";

import { useState } from "react";
import { Check, Copy, Smartphone } from "lucide-react";
import { IconTile, ListGroup, ListSection, RowContent } from "@/components/ios";

const STEPS = [
  "Buka aplikasi Shortcuts, ketuk +, lalu beri nama Money Note. Nama bahasa Inggris lebih mudah dikenali Siri.",
  "Tambahkan aksi Dictate Text. Buka panahnya, pilih Language: Indonesian dan Stop Listening: After Pause.",
  "Tambahkan aksi URL Encode. Isinya otomatis Dictated Text.",
  "Tambahkan aksi Open URLs. Tempel Alamat di atas, lalu tepat setelah tanda = pilih variabel URL Encoded Text. Jangan ada spasi.",
  "Jalankan sekali. Izinkan mikrofon, lalu masuk ke aplikasi di Safari. Cukup sekali, karena Safari tidak berbagi login dengan ikon di layar utama. Setelah masuk, jalankan lagi.",
  "Untuk tombol Aksi: Settings, Action Button, Shortcut, pilih Money Note. Untuk Siri: ucapkan “Siri, Money Note”, tunggu dikte menyala, baru bicara bahasa Indonesia.",
];

/** Siri belum mengerti Bahasa Indonesia, tetapi Dikte iPhone mengerti. Siri atau tombol Aksi hanya membuka pintasannya. */
export function ShortcutGuide({ address }: { address: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setCopied("ok"); } catch { setCopied("fail"); }
    setTimeout(() => setCopied("idle"), 2000);
  };
  return (
    <ListSection onNavy title="Pintasan iPhone" footer="Siri belum mengerti Bahasa Indonesia, jadi Siri hanya membuka pintasannya. Yang mendengarkan adalah Dikte iPhone, yang sudah bisa Bahasa Indonesia dan memerlukan internet.">
      <div className="space-y-3">
        <ListGroup>
          <li><RowContent icon={<IconTile icon={Smartphone} fg="#ffffff" bg="#5b21b6" />} title="Tombol Aksi atau Siri" subtitle="Bicara tanpa membuka aplikasi dulu" /></li>
          <li><button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-[52px] w-full items-center justify-center px-4 text-[15px] font-semibold text-brand">{open ? "Tutup panduan" : "Lihat cara memasang"}</button></li>
        </ListGroup>
        {open && (
          <>
            <ListGroup>
              <li className="flex items-center gap-3 py-2 pl-4 pr-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-ink-2">Alamat</p>
                  <p className="select-all break-all font-mono text-[13px] text-ink">{address}</p>
                </div>
                <button type="button" onClick={copy} aria-label="Salin Alamat" className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold text-brand hover:bg-ink/5">
                  {copied === "ok" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                  <span aria-live="polite">{copied === "ok" ? "Tersalin" : copied === "fail" ? "Tekan lama" : "Salin"}</span>
                </button>
              </li>
            </ListGroup>
            <ol className="glass space-y-2.5 rounded-[20px] px-4 py-3">
              {STEPS.map((s, i) => <li key={s} className="flex gap-3 text-sm leading-relaxed text-ink"><span className="num w-4 shrink-0 font-semibold text-brand" aria-hidden>{i + 1}</span><span>{s}</span></li>)}
            </ol>
          </>
        )}
      </div>
    </ListSection>
  );
}
