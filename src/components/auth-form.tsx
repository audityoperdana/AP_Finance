"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert, Button, Input, Label } from "@/components/ui";
import type { AuthState } from "@/app/(auth)/actions";

export function AuthForm({ mode, action }: { mode: "signin" | "signup"; action: (s: AuthState, f: FormData) => Promise<AuthState> }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const signup = mode === "signup";
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <h1 className="font-display text-xl font-extrabold">{signup ? "Buat akun" : "Masuk"}</h1>
        <p className="mt-1 text-sm text-ink-2">{signup ? "Setiap pasangan memakai akun masing-masing." : "Selamat datang kembali."}</p>
      </div>
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      {state?.info && <Alert tone="pos">{state.info}</Alert>}
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required inputMode="email" />
      </div>
      <div>
        <Label htmlFor="password" hint={signup ? "(min. 8 karakter)" : undefined}>Kata sandi</Label>
        <Input id="password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={8} />
      </div>
      {signup && (
        <div>
          <Label htmlFor="password2">Ulangi kata sandi</Label>
          <Input id="password2" name="password2" type="password" autoComplete="new-password" required minLength={8} />
        </div>
      )}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Memproses…" : signup ? "Daftar" : "Masuk"}</Button>
      <p className="text-center text-sm text-ink-2">
        {signup ? "Sudah punya akun? " : "Belum punya akun? "}
        <Link className="font-semibold text-brand underline-offset-2 hover:underline" href={signup ? "/masuk" : "/daftar"}>{signup ? "Masuk" : "Daftar"}</Link>
      </p>
    </form>
  );
}
