"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const KEY = "kk:hide-amounts";

export function PrivacyToggle() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(document.documentElement.classList.contains("hide-amounts")), []);
  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    document.documentElement.classList.toggle("hide-amounts", next);
    localStorage.setItem(KEY, next ? "1" : "0");
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={hidden} className="grid size-11 place-items-center rounded-xl border border-line bg-surface text-ink-2 hover:text-ink" aria-label={hidden ? "Tampilkan nominal" : "Sembunyikan nominal"} title={hidden ? "Tampilkan nominal" : "Sembunyikan nominal"}>
      {hidden ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
    </button>
  );
}

/** Dijalankan sebelum tampilan pertama agar tidak berkedip */
export const PRIVACY_BOOT_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="1")document.documentElement.classList.add("hide-amounts")}catch(e){}`;
