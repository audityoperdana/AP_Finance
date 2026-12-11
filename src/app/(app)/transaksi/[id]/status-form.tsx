"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label } from "@/components/ui";
import { setTransactionStatus } from "@/app/(app)/actions";

export function StatusForm({ id, cancelled }: { id: string; cancelled: boolean }) {
  const [state, action, pending] = useActionState(setTransactionStatus, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={cancelled ? "confirmed" : "cancelled"} />
      {!cancelled && (
        <div>
          <Label htmlFor="cancel_reason" hint="(opsional)">Alasan pembatalan</Label>
          <Input id="cancel_reason" name="cancel_reason" maxLength={200} placeholder="mis. Tercatat dua kali" />
        </div>
      )}
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" variant={cancelled ? "secondary" : "danger"} disabled={pending} className="w-full">
        {pending ? "Memproses…" : cancelled ? "Pulihkan transaksi" : "Batalkan transaksi"}
      </Button>
      <p className="text-xs text-ink-2">
        {cancelled ? "Transaksi akan dihitung kembali di saldo dan laporan." : "Transaksi yang dibatalkan tidak dihitung di saldo dan laporan, tetapi tetap tersimpan di riwayat."}
      </p>
    </form>
  );
}
