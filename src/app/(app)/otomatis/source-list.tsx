"use client";

import { useState, useTransition } from "react";
import { InlineField, ListGroup, inlineInputCls } from "@/components/ios";
import { Alert } from "@/components/ui";
import { setNotifSource } from "@/app/(app)/actions";

export function SourceList({ sources, accounts }: { sources: { source: string; account_id: string | null }[]; accounts: { id: string; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      {error && <Alert tone="neg">{error}</Alert>}
      <ListGroup>
        {sources.map((s, i) => (
          <InlineField key={s.source} id={`sumber-${i}`} label={s.source}>
            <select
              id={`sumber-${i}`}
              value={s.account_id ?? ""}
              disabled={pending}
              onChange={(e) => { const id = e.target.value; start(async () => setError((await setNotifSource(s.source, id))?.error ?? null)); }}
              className={inlineInputCls}
            >
              <option value="" disabled>Pilih akun</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </InlineField>
        ))}
      </ListGroup>
    </div>
  );
}
