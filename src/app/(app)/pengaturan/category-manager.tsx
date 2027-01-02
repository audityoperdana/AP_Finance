"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmSheet, IconTile, ListGroup, ListSection, RowContent, Segmented, Sheet, SwipeRow, inlineInputCls, type SwipeAction } from "@/components/ios";
import { Alert, Button } from "@/components/ui";
import { createCategory, deleteCategory, setCategoryArchived, updateCategory, type ActionResult } from "@/app/(app)/actions";
import { categoryIcon, groupTone } from "@/lib/category-icons";
import type { Category } from "@/lib/types";

type Kind = "expense" | "income";

export function CategoryManager({ categories, usage, isAdmin }: { categories: Category[]; usage: Record<string, number>; isAdmin: boolean }) {
  const [kind, setKind] = useState<Kind>("expense");
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [confirm, setConfirm] = useState<{ cat: Category; mode: "delete" | "archive" } | null>(null);
  const [notice, setNotice] = useState<ActionResult>(undefined);
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => {
    const m = new Map<string, Category[]>();
    for (const c of categories.filter((x) => x.kind === kind)) m.set(c.group_name, [...(m.get(c.group_name) ?? []), c]);
    return [...m.entries()];
  }, [categories, kind]);
  const groupNames = groups.map(([g]) => g);

  const run = (fn: (s: ActionResult, fd: FormData) => Promise<ActionResult>, fields: Record<string, string>, okText: string) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    startTransition(async () => {
      const res = await fn(undefined, fd);
      setConfirm(null);
      setNotice(res?.error ? res : { ok: true, message: okText });
    });
  };

  const actionsFor = (c: Category): SwipeAction[] => {
    const used = usage[c.id] ?? 0;
    const list: SwipeAction[] = [{ label: "Ubah", icon: Pencil, tone: "edit", onAction: () => setEditing(c) }];
    if (c.archived_at) list.push({ label: "Aktifkan", icon: ArchiveRestore, tone: "archive", onAction: () => run(setCategoryArchived, { id: c.id, archive: "0" }, `${c.name} aktif kembali.`) });
    else if (used > 0) list.push({ label: "Arsipkan", icon: Archive, tone: "archive", onAction: () => setConfirm({ cat: c, mode: "archive" }) });
    if (used === 0) list.push({ label: "Hapus", icon: Trash2, tone: "delete", onAction: () => setConfirm({ cat: c, mode: "delete" }) });
    return list;
  };

  return (
    <div className="space-y-4">
      <Segmented<Kind> onNavy label="Jenis kategori" value={kind} onChange={setKind} options={[{ value: "expense", label: "Pengeluaran" }, { value: "income", label: "Pemasukan" }]} />

      {notice?.error && <Alert tone="neg">{notice.error}</Alert>}
      {notice?.ok && <Alert tone="pos">{notice.message ?? "Tersimpan."}</Alert>}

      {groups.map(([group, list]) => {
        const tone = groupTone(group);
        return (
          <ListSection key={group} title={group} onNavy>
            <ListGroup>
              {list.map((c) => {
                const used = usage[c.id] ?? 0;
                const content = (
                  <RowContent
                    icon={<IconTile icon={categoryIcon(c.name, c.group_name)} fg={tone.fg} bg={tone.bg} />}
                    title={c.name}
                    muted={!!c.archived_at}
                    subtitle={c.archived_at ? "Diarsipkan · tersembunyi dari formulir" : used ? `${used} transaksi` : c.is_system ? undefined : "Kategori buatan sendiri"}
                  />
                );
                return isAdmin ? (
                  <SwipeRow key={c.id} label={c.name} actions={actionsFor(c)}>{content}</SwipeRow>
                ) : (
                  <li key={c.id}>{content}</li>
                );
              })}
            </ListGroup>
          </ListSection>
        );
      })}

      <ListGroup>
        <li>
          <button type="button" onClick={() => setEditing("new")} className="flex min-h-[52px] w-full items-center gap-3.5 pl-4 text-[15px] font-semibold text-brand">
            <span className="grid size-[30px] place-items-center rounded-[7px] bg-brand text-white" aria-hidden><Plus size={18} /></span>
            Tambah kategori {kind === "expense" ? "pengeluaran" : "pemasukan"}
          </button>
        </li>
      </ListGroup>
      {isAdmin && <p className="px-4 text-xs text-on-canvas">Geser kategori ke kiri untuk mengubah atau menghapus. Kategori yang sudah dipakai transaksi hanya bisa diarsipkan supaya riwayat tetap utuh.</p>}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Kategori baru" : "Ubah kategori"}>
        {editing !== null && (
          <CategoryEditor
            key={editing === "new" ? `new-${kind}` : editing.id}
            category={editing === "new" ? null : editing}
            kind={kind}
            groupNames={groupNames}
            onDone={(msg) => { setEditing(null); setNotice({ ok: true, message: msg }); }}
          />
        )}
      </Sheet>

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        pending={pending}
        tone={confirm?.mode === "archive" ? "archive" : "delete"}
        title={confirm?.mode === "archive" ? `Arsipkan “${confirm?.cat.name}”?` : `Hapus “${confirm?.cat.name}”?`}
        message={confirm?.mode === "archive"
          ? `Dipakai di ${usage[confirm.cat.id] ?? 0} transaksi, jadi tidak bisa dihapus. Setelah diarsipkan, kategori ini disembunyikan dari formulir, tetapi transaksi lamanya tetap utuh.`
          : "Kategori ini belum pernah dipakai. Tindakan ini tidak bisa dibatalkan."}
        confirmLabel={confirm?.mode === "archive" ? "Arsipkan" : "Hapus kategori"}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.mode === "archive") run(setCategoryArchived, { id: confirm.cat.id, archive: "1" }, `${confirm.cat.name} diarsipkan.`);
          else run(deleteCategory, { id: confirm.cat.id }, `${confirm.cat.name} dihapus.`);
        }}
      />
    </div>
  );
}

function CategoryEditor({ category, kind, groupNames, onDone }: { category: Category | null; kind: Kind; groupNames: string[]; onDone: (msg: string) => void }) {
  const [state, action, pending] = useActionState(category ? updateCategory : createCategory, undefined);
  const [name, setName] = useState(category?.name ?? "");
  useEffect(() => {
    if (state?.ok) onDone(category ? "Kategori diperbarui." : `${name} ditambahkan.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form action={action} className="space-y-4 pt-2">
      {category && <input type="hidden" name="id" value={category.id} />}
      {!category && <input type="hidden" name="kind" value={kind} />}
      <ul className="overflow-hidden rounded-[14px] bg-white [&>li+li]:border-t [&>li+li]:border-ink/10">
        <li className="flex min-h-[52px] items-center gap-3 px-4">
          <label htmlFor="cat-name" className="w-24 shrink-0 text-[15px]">Nama</label>
          <input id="cat-name" name="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Arisan" className={inlineInputCls} autoFocus />
        </li>
        <li className="flex min-h-[52px] items-center gap-3 px-4">
          <label htmlFor="cat-group" className="w-24 shrink-0 text-[15px]">Kelompok</label>
          <input id="cat-group" name="group_name" list="cat-group-list" required maxLength={60} defaultValue={category?.group_name ?? (kind === "income" ? "Pemasukan" : groupNames[0] ?? "Rumah Tangga")} className={inlineInputCls} />
          <datalist id="cat-group-list">{groupNames.map((g) => <option key={g} value={g} />)}</datalist>
        </li>
      </ul>
      {category?.is_system && <p className="px-4 text-xs text-ink-2">Kategori bawaan. Mengganti nama juga mengubah tampilannya di transaksi lama.</p>}
      {state?.error && <Alert tone="neg">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Menyimpan…" : category ? "Simpan perubahan" : "Tambah kategori"}</Button>
    </form>
  );
}
