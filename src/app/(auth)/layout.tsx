import { Wallet } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-hero text-white" aria-hidden><Wallet size={20} /></span>
          <span className="font-display text-lg font-extrabold text-ink">Keuangan Keluarga</span>
        </div>
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
