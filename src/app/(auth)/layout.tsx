import { Wallet } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main data-hue="blue" className="shell flex min-h-dvh items-center justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] pt-[calc(env(safe-area-inset-top)+2.5rem)]">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-brand text-white" aria-hidden><Wallet size={20} /></span>
          <span className="font-display text-lg font-bold text-on-canvas">Keuangan Keluarga</span>
        </div>
        <div className="glass rounded-[var(--radius-card)] p-6">{children}</div>
      </div>
    </main>
  );
}
