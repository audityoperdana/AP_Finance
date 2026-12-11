"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label } from "@/components/ui";
import { acceptInvite, createFamily } from "./actions";

export function CreateFamilyForm() {
  const [state, action, pending] = useActionState(createFamily, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <div>
        <Label htmlFor="family_name">Nama keluarga</Label>
        <Input id="family_name" name="family_name" placeholder="mis. Keluarga Santoso" required maxLength={60} />
      </div>
      <div>
        <Label htmlFor="display_name">Nama panggilan Anda</Label>
        <Input id="display_name" name="display_name" placeholder="mis. Ayah / Budi" required maxLength={60} />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Membuat…" : "Buat ruang keluarga"}</Button>
      <p className="text-xs text-ink-2">Anda menjadi Administrator. Pasangan diundang dari menu Anggota Keluarga.</p>
    </form>
  );
}

export function AcceptInviteForm({ inviteId, familyName }: { inviteId: string; familyName: string }) {
  const [state, action, pending] = useActionState(acceptInvite, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <p className="text-sm text-ink-2">Anda diundang bergabung ke <strong className="text-ink">{familyName}</strong>.</p>
      <input type="hidden" name="invite_id" value={inviteId} />
      <div>
        <Label htmlFor="display_name">Nama panggilan Anda</Label>
        <Input id="display_name" name="display_name" placeholder="mis. Bunda / Ani" required maxLength={60} />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Bergabung…" : "Gabung keluarga"}</Button>
    </form>
  );
}
