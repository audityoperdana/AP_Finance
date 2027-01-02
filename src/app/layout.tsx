import type { Metadata, Viewport } from "next";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import { PRIVACY_BOOT_SCRIPT, THEME_BOOT_SCRIPT } from "@/lib/boot-scripts";

// Font di-host sendiri (fontsource): build tidak bergantung pada jaringan Google Fonts.

export const metadata: Metadata = {
  title: { default: "Keuangan Keluarga", template: "%s · Keuangan Keluarga" },
  description: "Kelola keuangan keluarga bersama: pemasukan, pengeluaran, anggaran, tabungan, dan utang.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Keuangan", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b0d0e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // isi area di balik notch / Dynamic Island; jarak aman diatur lewat env(safe-area-inset-*)
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${PRIVACY_BOOT_SCRIPT};${THEME_BOOT_SCRIPT}` }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
