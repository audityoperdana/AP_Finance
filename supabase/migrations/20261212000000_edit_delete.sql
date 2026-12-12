-- Tahap 1.1: kategori bisa diubah & dihapus, anggaran bulanan bisa dihapus.
-- Aman dijalankan ulang.

-- Hapus kategori: hanya Administrator. Kategori yang sudah dipakai transaksi
-- tetap ditolak oleh foreign key (histori aman); aplikasi menyarankan "Arsipkan".
drop policy if exists categories_delete on public.categories;
create policy categories_delete on public.categories
  for delete using (public.is_family_admin(family_id));

-- Baris anggaran yang menunjuk kategori ikut terhapus bersama kategorinya.
alter table public.budget_lines drop constraint if exists budget_lines_category_id_fkey;
alter table public.budget_lines
  add constraint budget_lines_category_id_fkey
  foreign key (category_id) references public.categories(id) on delete cascade;

-- Hapus anggaran satu bulan: hanya Administrator (baris ikut terhapus via cascade).
drop policy if exists budgets_delete on public.budgets;
create policy budgets_delete on public.budgets
  for delete using (public.is_family_admin(family_id));

-- Kategori yang sedang dipakai transaksi (untuk menampilkan tombol yang tepat).
create or replace view public.category_usage with (security_invoker = true) as
  select category_id, count(*)::int as txn_count
  from public.transactions
  where category_id is not null
  group by category_id;
grant select on public.category_usage to authenticated;
