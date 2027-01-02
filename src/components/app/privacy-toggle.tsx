"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { PRIVACY_KEY as KEY } from "@/lib/boot-scripts";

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
    <button type="button" onClick={toggle} aria-pressed={hidden} className="grid size-11 place-items-center glass-dark rounded-[10px] hover:bg-white/20" aria-label={hidden ? "Tampilkan nominal" : "Sembunyikan nominal"} title={hidden ? "Tampilkan nominal" : "Sembunyikan nominal"}>
      {hidden ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
    </button>
  );
}

