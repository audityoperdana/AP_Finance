import type { CSSProperties } from "react";

/** Warna terang dari pasangan fg/bg lama: rona warna yang lebih gelap, dibuat menyala. */
function litColor(fg: string, bg: string): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const sum = (c: number[]) => c[0] + c[1] + c[2];
  const [a, b] = [rgb(fg), rgb(bg)];
  const [r, g, bl] = sum(a) < sum(b) ? a : b;
  const max = Math.max(r, g, bl), d = max - Math.min(r, g, bl);
  if (d < 0.08) return "#a9b4cf";
  const h = max === r ? ((g - bl) / d + 6) % 6 : max === g ? (bl - r) / d + 2 : (r - g) / d + 4;
  return `hsl(${Math.round(h * 60)} ${Math.round(Math.min(1, 0.45 + d) * 92)}% ${h > 3.6 && h < 5.2 ? 70 : 60}%)`;
}

/** Dipakai bersama class .lit (globals.css). */
export const litStyle = (fg: string, bg: string) => ({ "--h-lit": litColor(fg, bg) }) as CSSProperties;
