import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Halaman yang baru dibuka tampil lagi seketika selama 30 detik. Menyimpan data dan perubahan real-time tetap mengosongkannya.
    staleTimes: { dynamic: 30 },
  },
};

export default nextConfig;
