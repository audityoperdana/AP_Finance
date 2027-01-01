import type { MetadataRoute } from "next";

/** Agar aplikasi bisa dipasang di layar utama. Di iPhone, notifikasi hanya jalan setelah dipasang. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Keuangan Keluarga", short_name: "Keuangan", lang: "id", start_url: "/", display: "standalone",
    background_color: "#0e2244", theme_color: "#1a3563",
    icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })),
  };
}
