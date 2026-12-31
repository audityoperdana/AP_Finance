"use client";

import { useEffect, useState } from "react";
import { Segmented } from "@/components/ios";
import { THEME_KEY as KEY } from "@/lib/boot-scripts";

type Theme = "system" | "light" | "dark";

export function ThemePicker() {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => { const t = localStorage.getItem(KEY); if (t === "light" || t === "dark") setTheme(t); }, []);
  return (
    <Segmented<Theme>
      onNavy label="Mode tampilan" value={theme}
      options={[{ value: "system", label: "Ikuti perangkat" }, { value: "light", label: "Terang" }, { value: "dark", label: "Gelap" }]}
      onChange={(t) => {
        setTheme(t);
        if (t === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, t);
        (window as unknown as { __kkTheme: () => void }).__kkTheme();
      }}
    />
  );
}
