"use client";

import { useEffect, useState } from "react";
import { Segmented } from "@/components/ios";
import { THEME_KEY as KEY } from "@/lib/boot-scripts";

type Theme = "system" | "light" | "dark";

export function ThemePicker() {
  const [theme, setTheme] = useState<Theme>("dark");
  useEffect(() => { const t = localStorage.getItem(KEY); if (t === "light" || t === "system") setTheme(t); }, []);
  return (
    <Segmented<Theme>
      onNavy label="Mode tampilan" value={theme}
      options={[{ value: "dark", label: "Gelap" }, { value: "light", label: "Terang" }, { value: "system", label: "Ikuti perangkat" }]}
      onChange={(t) => {
        setTheme(t);
        localStorage.setItem(KEY, t);
        (window as unknown as { __kkTheme: () => void }).__kkTheme();
      }}
    />
  );
}
