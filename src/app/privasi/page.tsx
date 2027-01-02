import type { Metadata } from "next";

// Halaman publik: Meta mensyaratkan URL kebijakan privasi sebelum aplikasi WhatsApp bisa diterbitkan.
export const metadata: Metadata = { title: "Kebijakan Privasi" };

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Data yang disimpan",
    items: [
      "Nama dan email akun untuk masuk ke aplikasi.",
      "Catatan keuangan yang Anda isi: transaksi, akun, kategori, anggaran, tujuan, dan utang.",
      "Jika Anda mengisinya: nomor, masa berlaku, dan CVV kartu, disimpan terenkripsi dan hanya terbuka dengan Face ID atau kata sandi. PIN tidak pernah diminta. Foto wajah atau sidik jari tetap di HP Anda.",
      "Foto yang Anda pilih untuk tampilan kartu.",
      "Jika Anda menghubungkan WhatsApp: nomor atau ID WhatsApp Anda, dan transaksi yang dibaca dari pesan Anda ke nomor bot.",
    ],
  },
  {
    title: "Cara data dipakai",
    items: [
      "Hanya untuk mencatat dan menampilkan keuangan keluarga Anda. Tidak dijual dan tidak dipakai untuk iklan.",
      "Catatan hanya bisa dibuka anggota keluarga yang sama.",
      "Pesan WhatsApp dibaca dengan aturan tetap di aplikasi ini, tanpa layanan AI.",
    ],
  },
  {
    title: "Layanan yang memproses data",
    items: [
      "Supabase menyimpan data, dan Vercel menjalankan aplikasi.",
      "Meta (WhatsApp) mengirimkan pesan antara Anda dan bot.",
      "Google Gemini membaca foto struk dan tangkapan layar kartu e-money atau Flazz, hanya jika Anda memakai fitur pindai. Aplikasi ini tidak menyimpan fotonya.",
      "Google Gemini mengubah rekaman suara menjadi teks, hanya jika Anda memakai tombol mikrofon di aplikasi. Aplikasi ini tidak menyimpan rekamannya. Pada paket gratis, Google dapat memakai kiriman untuk meningkatkan produknya.",
    ],
  },
  {
    title: "Menghapus data",
    items: [
      "Putuskan WhatsApp kapan saja di Pengaturan. Nomor Anda langsung dihapus dari aplikasi.",
      "Untuk menghapus akun dan semua catatan, hubungi administrator keluarga Anda di aplikasi ini.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] pt-[calc(env(safe-area-inset-top)+2.5rem)]">
      <h1 className="font-display text-2xl font-bold text-on-canvas">Kebijakan Privasi</h1>
      <p className="mt-2 text-on-canvas-2">Keuangan Keluarga adalah aplikasi pribadi untuk satu keluarga. Berlaku sejak 1 Januari 2027.</p>
      <div className="glass mt-6 space-y-6 rounded-[var(--radius-card)] p-6">
        {SECTIONS.map((s) => (
          <section key={s.title}>
            <h2 className="font-display text-lg font-semibold">{s.title}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              {s.items.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
