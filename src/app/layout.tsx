import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { PRIVACY_BOOT_SCRIPT } from "@/components/app/privacy-toggle";

// Font di-host sendiri (fontsource): build tidak bergantung pada jaringan Google Fonts.

export const metadata: Metadata = {
  title: { default: "Keuangan Keluarga", template: "%s · Keuangan Keluarga" },
  description: "Kelola keuangan keluarga bersama: pemasukan, pengeluaran, anggaran, tabungan, dan utang.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0f1b33",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRIVACY_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
