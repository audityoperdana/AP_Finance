-- =====================================================================
-- Siklus langganan, nomor kartu terkunci, gambar kartu sendiri, dan batalkan catatan notifikasi.
-- Jalankan setelah 20270101000000_notifikasi_konfirmasi.sql. Aman dijalankan ulang.
-- Tidak mengubah transaksi, saldo, atau pembayaran yang sudah ada.
-- =====================================================================

-- --------------------------------------------------------------------- Siklus langganan
-- Ditagih setiap <cycle_count> minggu atau bulan. cycle_anchor = tanggal tagihan pertama, dipakai untuk siklus mingguan.
alter table public.bills
  add column if not exists cycle_unit   text check (cycle_unit in ('week', 'month')),
  add column if not exists cycle_count  smallint check (cycle_count between 1 and 60),
  add column if not exists cycle_anchor date;
-- Kosong = ikuti kolom frequency yang lama, jadi langganan yang sudah ada tidak berubah.
alter table public.bills drop constraint if exists bills_cycle_check;
alter table public.bills add constraint bills_cycle_check check (cycle_unit is distinct from 'week' or cycle_anchor is not null);

-- Siklus mingguan bisa jatuh dua kali sebulan, jadi periodenya tanggal tagihannya sendiri, bukan tanggal 1.
alter table public.bill_payments drop constraint if exists bill_payments_period_check;

-- --------------------------------------------------------------------- Nomor kartu terkunci
-- Isinya sudah dienkripsi server sebelum sampai di sini. CVV dan PIN tidak pernah disimpan.
-- Tanpa policy dan tanpa hak untuk anggota: hanya server yang bisa membaca, setelah Face ID atau kata sandi cocok.
create table if not exists public.card_secrets (
  account_id  uuid primary key references public.accounts(id) on delete cascade,
  family_id   uuid not null references public.families(id) on delete cascade,
  payload     text not null check (char_length(payload) <= 400 and payload ~ '^v1\.'),
  updated_at  timestamptz not null default now()
);
-- Kunci Face ID / sidik jari tiap perangkat (WebAuthn). Hanya kunci publik, tidak ada data wajah.
create table if not exists public.card_passkeys (
  id          text primary key check (char_length(id) <= 1400),
  user_id     uuid not null references auth.users(id) on delete cascade,
  public_key  text not null check (char_length(public_key) <= 2000),
  counter     bigint not null default 0,
  transports  text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create index if not exists card_passkeys_user_idx on public.card_passkeys (user_id);
alter table public.card_secrets  enable row level security;
alter table public.card_passkeys enable row level security;
revoke all on public.card_secrets, public.card_passkeys from anon, authenticated;
grant select, insert, update, delete on public.card_secrets, public.card_passkeys to service_role;
grant select on public.accounts to service_role;

-- --------------------------------------------------------------------- Gambar kartu sendiri
create table if not exists public.card_images (
  account_id  uuid primary key references public.accounts(id) on delete cascade,
  family_id   uuid not null references public.families(id) on delete cascade,
  -- Foto yang sudah diperkecil di perangkat
  image       text not null check (char_length(image) <= 400000 and image ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/=]+$'),
  updated_at  timestamptz not null default now()
);
alter table public.card_images enable row level security;
drop policy if exists card_images_select on public.card_images;
drop policy if exists card_images_insert on public.card_images;
drop policy if exists card_images_update on public.card_images;
drop policy if exists card_images_delete on public.card_images;
create policy card_images_select on public.card_images for select using (public.is_family_member(family_id));
create policy card_images_insert on public.card_images for insert with check (public.is_family_admin(family_id) and exists (select 1 from public.accounts a where a.id = account_id and a.family_id = card_images.family_id));
create policy card_images_update on public.card_images for update using (public.is_family_admin(family_id)) with check (public.is_family_admin(family_id) and exists (select 1 from public.accounts a where a.id = account_id and a.family_id = card_images.family_id));
create policy card_images_delete on public.card_images for delete using (public.is_family_admin(family_id));
revoke all on public.card_images from anon, authenticated;
grant select, insert, update, delete on public.card_images to authenticated;

-- --------------------------------------------------------------------- Batalkan notifikasi yang baru dicatat
-- Transaksinya dibatalkan (tetap ada di riwayat) dan notifikasinya kembali menunggu dengan id baru,
-- karena id lama sudah dipakai sebagai penanda anti-dobel transaksi yang dibatalkan itu.
drop function if exists public.notif_undo(uuid);
create function public.notif_undo(p_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  n notification_inbox;
  v_new uuid := gen_random_uuid();
begin
  select * into n from notification_inbox
  where id = p_id and user_id = auth.uid() and family_id = my_family_id() and status = 'recorded' and reason = 'confirm' for update;
  if n.id is null or n.transaction_id is null then raise exception 'Catatan ini sudah dibatalkan'; end if;
  update transactions set status = 'cancelled', cancel_reason = 'Dibatalkan dari notifikasi' where id = n.transaction_id and family_id = n.family_id;
  update notification_inbox set id = v_new, status = 'pending', transaction_id = null where id = n.id;
  return v_new;
end $$;
revoke execute on function public.notif_undo(uuid) from public, anon;
grant  execute on function public.notif_undo(uuid) to authenticated;
