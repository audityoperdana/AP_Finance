"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label, Select } from "@/components/ui";
import { inviteMember, revokeInvite, setMemberRole } from "@/app/(app)/actions";

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteMember, undefined);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
      <div>
        <Label htmlFor="inv-email">Email pasangan / anggota</Label>
        <Input id="inv-email" name="email" type="email" required autoComplete="off" />
      </div>
      <div>
        <Label htmlFor="inv-role">Peran</Label>
        <Select id="inv-role" name="role" defaultValue="member">
          <option value="member">Anggota</option>
          <option value="admin">Administrator</option>
        </Select>
      </div>
      <div className="flex items-end"><Button type="submit" disabled={pending} className="w-full">Undang</Button></div>
      <div className="sm:col-span-3">
        {state?.error && <Alert tone="neg">{state.error}</Alert>}
        {state?.ok && <Alert tone="pos">Undangan dibuat. Minta pasangan mendaftar di aplikasi ini memakai email tersebut; undangan akan muncul otomatis.</Alert>}
      </div>
    </form>
  );
}

export function RevokeButton({ id }: { id: string }) {
  const [, action, pending] = useActionState(revokeInvite, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button disabled={pending} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-neg hover:bg-neg-soft">Batalkan undangan</button>
    </form>
  );
}

export function RoleSelect({ userId, role }: { userId: string; role: string }) {
  const [state, action, pending] = useActionState(setMemberRole, undefined);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="user_id" value={userId} />
      <label className="sr-only" htmlFor={`role-${userId}`}>Peran</label>
      <Select id={`role-${userId}`} name="role" defaultValue={role} className="!min-h-9 w-40 text-sm" onChange={(e) => e.currentTarget.form?.requestSubmit()} disabled={pending}>
        <option value="member">Anggota</option>
        <option value="admin">Administrator</option>
      </Select>
      {state?.error && <span className="text-xs text-neg" role="alert">{state.error}</span>}
    </form>
  );
}
